import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const API_PATHS = [
  "authenticate_user",
  "register_user",
  "find_room",
  "get_room_schedule",
  "make_reservation",
  "cancel_reservation",
  "get_all_reservations",
  "get_reservation_by_id",
  "check_in",
  "check_out",
];

const API_TARGET = process.env.API_TARGET || "http://127.0.0.1:8000";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: Object.fromEntries(
      API_PATHS.map((p) => [`/${p}`, { target: API_TARGET, changeOrigin: true }])
    ),
  },
});
