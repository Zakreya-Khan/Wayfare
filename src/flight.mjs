export function normalizeFlight(data, p) {
  const flight = data.data?.find(
    (v) =>
      [v.flight?.iata, v.flight?.codeshared?.flight_iata].some(
        (x) => x && x.toUpperCase() === p.number,
      ) &&
      v.departure?.iata === p.origin &&
      v.arrival?.iata === p.destination &&
      v.flight_date === p.date,
  );
  if (!flight)
    throw Error(
      "No exact flight report for that date and route. Check the airline directly.",
    );
  const d = flight.departure,
    a = flight.arrival;
  const value = (x) => (x == null ? undefined : String(x));
  return {
    checked: new Date().toISOString(),
    state: flight.flight_status || "unknown",
    source: "Aviationstack",
    departure: d.actual || d.estimated || d.scheduled,
    arrival: a.actual || a.estimated || a.scheduled,
    terminal: value(d.terminal),
    gate: value(d.gate),
    arrivalTerminal: value(a.terminal),
    arrivalGate: value(a.gate),
  };
}
