import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import listPlugin from "@fullcalendar/list";
import interactionPlugin from "@fullcalendar/interaction";
import { businessDate, displayBusinessDate } from "../../../shared/business-date.mjs";
import { api, message } from "../services/api";
import "./event-calendar.css";

const plugins = [dayGridPlugin, listPlugin, interactionPlugin];
const views = {
  dayGridMonth: "Month", dayGridWeek: "Week", dayGridDay: "Day", listWeek: "Agenda",
};
const categories = {
  bookings: ["Bookings", "#1d4ed8"],
  completed: ["Completed events", "#166534"],
  staff: ["Staff assignments", "#6b21a8"],
  equipment: ["Equipment reservations", "#9a3412"],
  albums: ["Album deliveries", "#115e59"],
  maintenance: ["Equipment maintenance", "#475569"],
  cancelled: ["Cancelled bookings", "#b91c1c"],
};

export default function EventCalendar({ user, Heading, ErrorBox, Modal }) {
  const calendar = useRef(null);
  const [selected, setSelected] = useState(businessDate);
  const [initialView] = useState(() => window.matchMedia("(max-width: 640px)").matches ? "listWeek" : "dayGridMonth");
  const [view, setView] = useState(initialView);
  const [range, setRange] = useState(null);
  const [rows, setRows] = useState([]);
  const [hidden, setHidden] = useState([]);
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const today = businessDate();
  const start = range?.start;
  const end = range?.end;

  useEffect(() => {
    if (!start || !end) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setRows([]);
    api.get("/calendar", { params: { start, end }, signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setRows(data.data); })
      .catch((err) => { if (!controller.signal.aborted) setError(message(err)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [start, end, attempt]);

  const events = rows.filter((row) => !hidden.includes(row.category)).map((row) => ({
    ...row, allDay: true, interactive: true, backgroundColor: categories[row.category][1],
    borderColor: categories[row.category][1], textColor: "#fff",
  }));

  function goTo(day) {
    if (!day) return;
    setSelected(day);
    calendar.current.getApi().gotoDate(day);
  }

  function move(action) {
    const instance = calendar.current.getApi();
    instance[action]();
    setSelected(instance.getDate().toISOString().slice(0, 10));
  }

  return (
    <>
      <Heading title="Event calendar" />
      <section className="card studio-calendar" aria-label="Event calendar">
        <div className="calendar-toolbar">
          <h2 aria-live="polite">{range?.title}</h2>
          <div className="calendar-controls">
            <div className="calendar-navigation">
              <button onClick={() => move("prev")} aria-label="Previous period"><ChevronLeft size={17} /></button>
              <button onClick={() => move("next")} aria-label="Next period"><ChevronRight size={17} /></button>
            </div>
            <button onClick={() => goTo(today)}>Today</button>
            <input aria-label="Date" type="date" value={selected} onChange={(e) => goTo(e.target.value)} />
            <select aria-label="Calendar view" value={view} onChange={(e) => {
              setView(e.target.value);
              calendar.current.getApi().changeView(e.target.value, selected);
            }}>{Object.entries(views).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
          </div>
        </div>
        <fieldset className="calendar-legend">
          <legend className="sr-only">Filter by category</legend>
          {Object.entries(categories).filter(([key]) =>
            user.role === "admin" || !["equipment", "maintenance"].includes(key)
          ).map(([key, [label, color]]) => (
            <label key={key} className="calendar-filter" style={{ "--category-color": color }}>
              <input type="checkbox" checked={!hidden.includes(key)} onChange={(e) => {
                const checked = e.target.checked;
                setHidden((previous) => checked ? previous.filter((item) => item !== key) : [...previous, key]);
              }} />
              <span className="calendar-swatch" aria-hidden="true"><Check size={9} strokeWidth={3} /></span>
              {label}
            </label>
          ))}
        </fieldset>
        {loading && <p role="status">Loading calendar events…</p>}
        <ErrorBox error={error} />
        {error && <button onClick={() => setAttempt((value) => value + 1)}>Retry calendar</button>}
        <div className="calendar-grid" aria-busy={loading}>
          <FullCalendar
            ref={calendar} plugins={plugins} initialView={initialView}
            initialDate={today} now={today} timeZone="UTC" firstDay={1}
            headerToolbar={false} events={events} height="auto" dayMaxEvents={4} fixedWeekCount={false}
            noEventsContent={loading || error ? "" : "No events in this period"}
            datesSet={({ startStr, endStr, view: current }) => setRange({
              start: startStr.slice(0, 10), end: endStr.slice(0, 10), title: current.title,
            })}
            dateClick={({ dateStr }) => setSelected(dateStr)}
            dayCellClassNames={({ date }) =>
              date.toISOString().slice(0, 10) === selected ? ["calendar-selected-day"] : []
            }
            dayHeaderClassNames={({ date }) =>
              date.toISOString().slice(0, 10) === selected ? ["calendar-selected-day"] : []
            }
            eventClassNames={({ event: entry }) => [`calendar-event-${entry.extendedProps.category}`]}
            eventContent={({ event: entry }) => (
              <span className="calendar-event-label">
                <span className="sr-only">{categories[entry.extendedProps.category][0]}: </span>
                {entry.title}
              </span>
            )}
            eventClick={({ event: entry }) => setEvent({
              ...entry.extendedProps, title: entry.title, start: entry.startStr,
            })}
          />
        </div>
      </section>
      {event && (
        <Modal title={event.title} close={() => setEvent(null)}>
          <p>{categories[event.category][0]} · {displayBusinessDate(event.start)}</p>
          <p>{event.detail} · {event.status}</p>
          <div className="modal-footer">
            {event.booking_id && <Link to={`/bookings?booking=${event.booking_id}`}>View booking</Link>}
            {event.category === "albums" && <Link to="/albums">View albums</Link>}
            {["equipment", "maintenance"].includes(event.category) && <Link to="/equipment">View equipment</Link>}
            <button onClick={() => setEvent(null)}>Close</button>
          </div>
        </Modal>
      )}
    </>
  );
}
