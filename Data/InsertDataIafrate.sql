insert into AppUser (FirstName, LastName, Email, PasswordHash, UserRole)
values ('Michael', 'Iafrate',   'miafrate@mix.wvu.edu',   0x01, 'Student'),
       ('Carter',  'Reed',      'ccarter@mix.wvu.edu',    0x01, 'Student'),
       ('Dana',    'Whitfield', 'dwhitfield@mix.wvu.edu', 0x01, 'Student'),
       ('Priya',   'Raman',     'praman@mix.wvu.edu',     0x01, 'Student'),
       ('Jordan',  'Bennett',   'jbennett@mail.wvu.edu',  0x01, 'Admin');

go

insert into Room (RoomNumber, Floor, Seats, Whiteboard, CurrentStatus)
values ('130', 1,  4, 1, 'Available'),
       ('225', 2,  6, 1, 'Available'),
       ('230', 2,  4, 0, 'In use'),
       ('335', 3,  8, 1, 'Available'),
       ('450', 4, 12, 1, 'Available');

go

insert into Reservation (AppUserID, CheckInDateTime, CheckOutDateTime, TotalTime, ReservationStatus)
values (1, NULL,      NULL,      30, 'Booked'),
       (2, NULL,      NULL,      30, 'Booked'),
       (1, NULL,      NULL,      30, 'Booked'),
       (3, GETDATE(), NULL,      45, 'CheckedIn'),
       (4, NULL,      NULL,      30, 'Cancelled'),
       (5, NULL,      NULL,      30, 'Booked'),
       (2, GETDATE(), GETDATE(), 30, 'Completed'),
       (3, NULL,      NULL,      30, 'Booked'),
       (4, NULL,      NULL,      30, 'Booked'),
       (1, NULL,      NULL,      15, 'Booked'),
       (4, GETDATE(), GETDATE(), 30, 'Completed'),
       (5, NULL,      NULL,      30, 'Cancelled');

go

declare @Today DATE = cast(GETDATE() as DATE);

insert into RoomAvailability (RoomID, Date, StartTime, EndTime, AvailabilityStatus, ReservationID)
values (1, @Today, '08:00', '08:15', 0, 1),
       (1, @Today, '08:15', '08:30', 0, 1),
       (1, @Today, '08:30', '08:45', 0, 3),
       (1, @Today, '08:45', '09:00', 0, 3),
       (1, @Today, '09:00', '09:15', 1, NULL),

       (2, @Today, '08:00', '08:15', 0, 2),
       (2, @Today, '08:15', '08:30', 0, 2),
       (2, @Today, '08:30', '08:45', 1, NULL),
       (2, @Today, '08:45', '09:00', 0, 8),
       (2, @Today, '09:00', '09:15', 0, 8),

       (3, @Today, '08:00', '08:15', 0, 4),
       (3, @Today, '08:15', '08:30', 0, 4),
       (3, @Today, '08:30', '08:45', 0, 4),
       (3, @Today, '08:45', '09:00', 1, NULL),
       (3, @Today, '09:00', '09:15', 1, NULL),

       (4, @Today, '08:00', '08:15', 0, 6),
       (4, @Today, '08:15', '08:30', 0, 6),
       (4, @Today, '08:30', '08:45', 0, 9),
       (4, @Today, '08:45', '09:00', 0, 9),
       (4, @Today, '09:00', '09:15', 1, NULL),

       (5, @Today, '08:00', '08:15', 0, 11),
       (5, @Today, '08:15', '08:30', 0, 11),
       (5, @Today, '08:30', '08:45', 0, 7),
       (5, @Today, '08:45', '09:00', 0, 7),
       (5, @Today, '09:00', '09:15', 0, 10);

go

declare @Today DATE = cast(GETDATE() as DATE);

with Days as (
    select @Today as SlotDate
    union all
    select dateadd(day, 1, SlotDate) from Days where SlotDate < dateadd(day, 20, @Today)
),
Times as (
    select cast('08:00' as TIME) as StartTime
    union all
    select dateadd(minute, 15, StartTime) from Times where StartTime < '19:45'
)
insert into RoomAvailability (RoomID, Date, StartTime, EndTime, AvailabilityStatus, ReservationID)
select r.RoomID, d.SlotDate, t.StartTime, dateadd(minute, 15, t.StartTime), 1, NULL
from Room r
cross join Days d
cross join Times t
where not exists (
    select 1 from RoomAvailability a
    where a.RoomID = r.RoomID and a.Date = d.SlotDate and a.StartTime = t.StartTime
)
option (maxrecursion 200);

go

declare @Today DATE = cast(GETDATE() as DATE);
declare @Bookings table (
    BookingOrder INT identity(1,1),
    AppUserID INT,
    RoomID INT,
    DaysAhead INT,
    StartTime TIME,
    EndTime TIME
);

insert into @Bookings (AppUserID, RoomID, DaysAhead, StartTime, EndTime)
values (1, 1, 1, '10:00', '11:00'),
       (2, 2, 1, '13:00', '14:30'),
       (3, 3, 1, '09:00', '10:00'),
       (4, 4, 1, '15:00', '17:00'),
       (5, 5, 1, '11:00', '12:00'),
       (1, 4, 2, '14:00', '15:30'),
       (2, 1, 2, '09:30', '10:30'),
       (3, 5, 2, '16:00', '17:00'),
       (4, 2, 3, '12:00', '13:00'),
       (5, 3, 3, '10:00', '11:30'),
       (1, 2, 4, '18:00', '19:00'),
       (3, 1, 5, '13:00', '14:00');

declare @i INT = 1;
declare @Count INT = (select count(*) from @Bookings);
declare @NewReservationID INT;

while @i <= @Count
begin
    insert into Reservation (AppUserID, TotalTime, ReservationStatus)
    select AppUserID, datediff(minute, StartTime, EndTime), 'Booked'
    from @Bookings where BookingOrder = @i;

    set @NewReservationID = SCOPE_IDENTITY();

    update a
    set a.ReservationID = @NewReservationID,
        a.AvailabilityStatus = 0
    from RoomAvailability a
    inner join @Bookings b on b.BookingOrder = @i
    where a.RoomID = b.RoomID
      and a.Date = dateadd(day, b.DaysAhead, @Today)
      and a.StartTime >= b.StartTime
      and a.StartTime < b.EndTime;

    set @i = @i + 1;
end

go

select count(*) as AppUserRows from AppUser;
select count(*) as RoomRows from Room;
select count(*) as RoomAvailabilityRows from RoomAvailability;
select count(*) as ReservationRows from Reservation;
