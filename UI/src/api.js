import { load, save } from "./storage.js";
import { SLOT_MINUTES, timeToMinutes, todayISO } from "./format.js";

async function request(method, path, params = {}) {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined && value !== "") qs.append(key, String(value));
  }
  const url = `/${path}/${qs.toString() ? `?${qs}` : ""}`;

  let res;
  try {
    res = await fetch(url, { method });
  } catch {
    throw new Error("Can't reach the server. Check your connection and try again.");
  }

  let body = null;
  try {
    body = await res.json();
  } catch {
  }

  if (!res.ok) {
    throw new Error(errorText(body) || `Request failed (${res.status}).`);
  }
  return body;
}

function errorText(body) {
  if (!body) return "";
  const { detail } = body;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((d) => d.msg).join(" ");
  return "";
}

function succeeded(body) {
  return /successfully/i.test(body?.status_message || "");
}

async function mutate(path, params) {
  const body = await request("POST", path, params);
  if (!succeeded(body)) {
    throw new Error(body?.status_message?.replace(/^Error occurred:\s*/, "") || "Something went wrong.");
  }
  return body;
}

async function getRooms(filters = {}) {
  const res = await request("GET", "find_room", filters);
  return res.data || [];
}

const hhmm = (t) => String(t).slice(0, 5);

function slotKey(s) {
  return [s.RoomID, String(s.Date).slice(0, 10), hhmm(s.StartTime), hhmm(s.EndTime)].join("|");
}

function parseSlotKey(key) {
  const [roomId, date, start, end] = String(key).split("|");
  return { roomId: Number(roomId), date, start, end };
}

function splitIntoSlots(start, end) {
  const out = [];
  for (let m = timeToMinutes(start); m + SLOT_MINUTES <= timeToMinutes(end); m += SLOT_MINUTES) {
    const t = (n) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}:00`;
    out.push({ StartTime: t(m), EndTime: t(m + SLOT_MINUTES) });
  }
  return out;
}

const HOLDS_KEY = "pendingHolds";
const isLocalHold = (id) => String(id).startsWith("hold-");
const loadHolds = () => load(HOLDS_KEY, {});
const saveHolds = (holds) => save(HOLDS_KEY, holds);

export const api = {
  authenticateUser: (email, password) =>
    request("GET", "authenticate_user", { email, password }),

  registerUser: ({ firstName, lastName, email, password }) =>
    mutate("register_user", { first_name: firstName, last_name: lastName, email, password }),

  checkRoomAvailability: async (filters) => {
    const [schedule, rooms] = await Promise.all([
      request("GET", "get_room_schedule", { slot_date: filters.available_date, free_only: true }),
      getRooms({ min_seats: filters.seats, whiteboard: filters.whiteboard }),
    ]);
    const roomsById = new Map(rooms.map((r) => [r.RoomID, r]));

    const from = filters.start_time ? timeToMinutes(filters.start_time) : null;
    const to = filters.end_time ? timeToMinutes(filters.end_time) : null;
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const isToday = filters.available_date === todayISO();

    const data = (schedule.data || [])
      .filter((s) => roomsById.has(s.RoomID))
      .filter((s) => {
        const start = timeToMinutes(s.StartTime);
        const end = timeToMinutes(s.EndTime);
        if (from !== null && start < from) return false;
        if (to !== null && end > to) return false;
        if (isToday && start < nowMinutes) return false;
        return true;
      })
      .map((s) => {
        const room = roomsById.get(s.RoomID);
        return {
          RoomAvailabilityID: slotKey(s),
          RoomID: s.RoomID,
          RoomNumber: room.RoomNumber,
          Floor: room.Floor,
          Seats: room.Seats,
          Whiteboard: room.Whiteboard,
          AvailableDate: String(s.Date).slice(0, 10),
          StartTime: s.StartTime,
          EndTime: s.EndTime,
        };
      });
    return { data };
  },

  startReservation: async (appUserId) => {
    const id = `hold-${Date.now()}`;
    const holds = loadHolds();
    holds[id] = { appUserId, slots: [] };
    saveHolds(holds);
    return { reservation_id: id };
  },

  holdSlot: async (reservationId, roomAvailabilityId) => {
    const holds = loadHolds();
    if (!holds[reservationId]) throw new Error("This hold has expired. Search again.");
    holds[reservationId].slots.push(parseSlotKey(roomAvailabilityId));
    saveHolds(holds);
    return { status_message: "Slot held." };
  },

  confirmReservation: async (reservationId) => {
    const holds = loadHolds();
    const hold = holds[reservationId];
    if (!hold || hold.slots.length === 0) {
      return { confirmed: false, status_message: "This hold has expired. Search again." };
    }
    const slots = hold.slots.slice().sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));
    const body = await request("POST", "make_reservation", {
      app_user_id: hold.appUserId,
      room_id: slots[0].roomId,
      slot_date: slots[0].date,
      start_time: slots[0].start,
      end_time: slots[slots.length - 1].end,
    });
    delete holds[reservationId];
    saveHolds(holds);
    const confirmed = succeeded(body) && !!body.reservation_id;
    return {
      confirmed,
      reservation_id: body.reservation_id,
      status_message: body.status_message?.replace(/^Error occurred:\s*/, ""),
    };
  },

  cancelReservation: async (reservationId) => {
    if (isLocalHold(reservationId)) {
      const holds = loadHolds();
      delete holds[reservationId];
      saveHolds(holds);
      return { status_message: "Hold released." };
    }
    return mutate("cancel_reservation", { reservation_id: reservationId });
  },

  getUserReservations: async (appUserId) => {
    const res = await request("GET", "get_all_reservations", { app_user_id: appUserId });
    const data = (res.data || []).map((r) => ({
      ...r,
      ReservationDateTime: r.DateTime,
      TotalTimeReserved: r.TotalTime,
    }));
    return { data };
  },

  getReservationDetails: async (reservationId) => {
    const [res, rooms] = await Promise.all([
      request("GET", "get_reservation_by_id", { reservation_id: reservationId }),
      getRooms(),
    ]);
    const row = (res.data || [])[0];
    if (!row || !row.RoomNumber) return { data: [] };
    const room = rooms.find((r) => r.RoomNumber === row.RoomNumber) || {};
    const data = splitIntoSlots(row.StartTime, row.EndTime).map((s) => ({
      ...s,
      RoomNumber: row.RoomNumber,
      Floor: room.Floor,
      Seats: room.Seats,
      Whiteboard: room.Whiteboard,
      AvailableDate: String(row.Date).slice(0, 10),
    }));
    return { data };
  },

  checkIn: (reservationId) => mutate("check_in", { reservation_id: reservationId }),

  checkOut: (reservationId) => mutate("check_out", { reservation_id: reservationId }),

  getOccupancyStatusForAllRooms: async () => {
    const rooms = await getRooms();
    const data = rooms.map((r) => ({
      RoomID: r.RoomID,
      RoomNumber: r.RoomNumber,
      Floor: r.Floor,
      Seats: r.Seats,
      Whiteboard: r.Whiteboard,
      RoomOccupancyStatus: r.CurrentStatus === "In use" ? "Occupied" : r.CurrentStatus,
    }));
    return { data };
  },
};
