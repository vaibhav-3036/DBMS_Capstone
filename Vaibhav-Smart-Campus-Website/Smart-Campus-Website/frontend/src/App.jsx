import React, { useEffect, useState } from "react";

const API = "http://localhost:5000/api";

export default function App() {
  const [page, setPage] = useState("Dashboard");
  const [dashboard, setDashboard] = useState({ resources: 0, pending: 0, approved: 0, users: 0 });
  const [resources, setResources] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [message, setMessage] = useState("");
  const [form, setForm] = useState({
    resource_id: "",
    booking_date: "",
    start_time: "10:00",
    end_time: "11:00",
    purpose: ""
  });

  async function loadData() {
    try {
      const [dashRes, resourceRes, bookingRes] = await Promise.all([
        fetch(`${API}/dashboard`),
        fetch(`${API}/resources`),
        fetch(`${API}/bookings`)
      ]);
      if (!dashRes.ok || !resourceRes.ok || !bookingRes.ok) throw new Error("Could not load data");
      setDashboard(await dashRes.json());
      setResources(await resourceRes.json());
      setBookings(await bookingRes.json());
    } catch {
      setMessage("Backend connect nahi ho raha. Backend aur MySQL start karke refresh karo.");
    }
  }

  useEffect(() => { loadData(); }, []);

  function updateForm(event) {
    setForm({ ...form, [event.target.name]: event.target.value });
  }

  async function createBooking(event) {
    event.preventDefault();
    setMessage("");
    try {
      const response = await fetch(`${API}/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Booking failed");
      setMessage("Booking request submitted successfully!");
      setForm({ resource_id: "", booking_date: "", start_time: "10:00", end_time: "11:00", purpose: "" });
      await loadData();
      setPage("Bookings");
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function changeStatus(id, status) {
    try {
      const response = await fetch(`${API}/bookings/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not update booking");
      setMessage(`Booking ${status.toLowerCase()} successfully.`);
      await loadData();
    } catch (error) {
      setMessage(error.message);
    }
  }

  const navItems = ["Dashboard", "Resources", "New Booking", "Bookings"];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-logo-wrap">
          <img className="brand-logo" src="https://www.krmangalam.edu.in/img/KRMU-Logo-NAAC.webp" alt="K.R. Mangalam University logo" />
        </div>
        <div className="brand-title">Smart Campus</div>
        <div className="brand-subtitle">K.R. Mangalam University</div>
        <nav>
          {navItems.map(item => (
            <button key={item} className={page === item ? "nav-link active" : "nav-link"} onClick={() => setPage(item)}>
              <span>{item === "Dashboard" ? "▦" : item === "Resources" ? "▣" : item === "New Booking" ? "+" : "☷"}</span>
              {item}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">Resource & Lab Booking<br /><small>Student demo portal</small></div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div>
            <div className="eyebrow">CAMPUS RESOURCE PORTAL</div>
            <h1>{page}</h1>
          </div>
          <div className="user-chip"><span className="avatar">VS</span><span>Vaibhav</span></div>
        </header>

        {message && <div className="message">{message}<button onClick={() => setMessage("")}>×</button></div>}

        {page === "Dashboard" && (
          <>
            <section className="welcome">
              <div>
                <div className="eyebrow light">WELCOME TO YOUR CAMPUS</div>
                <h2>Book campus resources<br />in a few simple steps.</h2>
                <p>Find a lab, classroom or equipment and send a booking request.</p>
                <button className="primary-btn" onClick={() => setPage("New Booking")}>Create a booking <span>→</span></button>
              </div>
              <div className="welcome-art">
                <div className="campus-photo">
                  <img src="https://www.krmangalam.edu.in/img/modules/home/visit/campus-visit.webp" alt="K.R. Mangalam University campus" />
                </div>
                <div className="art-label">K.R. MANGALAM UNIVERSITY</div>
              </div>
            </section>
            <section className="stats-grid">
              <Stat title="Total Resources" value={dashboard.resources} note="Campus facilities" />
              <Stat title="Pending Requests" value={dashboard.pending} note="Waiting for approval" />
              <Stat title="Approved Bookings" value={dashboard.approved} note="Ready to use" />
              <Stat title="Registered Users" value={dashboard.users} note="Campus members" />
            </section>
            <section className="section-heading"><div><div className="eyebrow">GET STARTED</div><h2>Quick actions</h2></div></section>
            <div className="quick-grid">
              <button className="quick-card" onClick={() => setPage("Resources")}><span className="quick-icon">▣</span><b>Explore resources</b><small>View labs, rooms and equipment</small><span className="arrow">↗</span></button>
              <button className="quick-card" onClick={() => setPage("New Booking")}><span className="quick-icon orange">＋</span><b>Book a resource</b><small>Submit a new booking request</small><span className="arrow">↗</span></button>
              <button className="quick-card" onClick={() => setPage("Bookings")}><span className="quick-icon purple">☷</span><b>My bookings</b><small>Check request status</small><span className="arrow">↗</span></button>
            </div>
          </>
        )}

        {page === "Resources" && (
          <section className="content-card">
            <div className="section-heading"><div><div className="eyebrow">CAMPUS DIRECTORY</div><h2>Available resources</h2></div><span className="count-pill">{resources.length} resources</span></div>
            <div className="resource-grid">
              {resources.map(resource => (
                <article className="resource-card" key={resource.resource_id}>
                  <div className="resource-icon">{resource.type_name?.toLowerCase().includes("lab") ? "⌘" : "▣"}</div>
                  <div className="resource-type">{resource.type_name || "CAMPUS RESOURCE"}</div>
                  <h3>{resource.resource_name}</h3>
                  <p>{resource.location_name}</p>
                  <div className="resource-footer"><span className={resource.status === "Available" ? "status available" : "status unavailable"}>{resource.status}</span><button onClick={() => { setForm({ ...form, resource_id: String(resource.resource_id) }); setPage("New Booking"); }}>Book →</button></div>
                </article>
              ))}
            </div>
            {resources.length === 0 && <p className="empty">No resources found. Check the database seed data.</p>}
          </section>
        )}

        {page === "New Booking" && (
          <section className="content-card form-card">
            <div className="eyebrow">BOOK A CAMPUS FACILITY</div>
            <h2>New booking request</h2>
            <p className="muted">Choose a resource and enter the time you need it.</p>
            <form onSubmit={createBooking} className="booking-form">
              <label>Choose resource
                <select name="resource_id" value={form.resource_id} onChange={updateForm} required>
                  <option value="">Select a resource</option>
                  {resources.map(r => <option key={r.resource_id} value={r.resource_id}>{r.resource_name} — {r.location_name}</option>)}
                </select>
              </label>
              <label>Booking date<input type="date" name="booking_date" value={form.booking_date} onChange={updateForm} min={new Date().toISOString().slice(0,10)} required /></label>
              <div className="form-row">
                <label>Start time<input type="time" name="start_time" value={form.start_time} onChange={updateForm} required /></label>
                <label>End time<input type="time" name="end_time" value={form.end_time} onChange={updateForm} required /></label>
              </div>
              <label>Purpose of booking<textarea name="purpose" rows="3" value={form.purpose} onChange={updateForm} placeholder="Example: DBMS practical work" required /></label>
              <button className="primary-btn submit-btn" type="submit">Submit request <span>→</span></button>
            </form>
          </section>
        )}

        {page === "Bookings" && (
          <section className="content-card">
            <div className="section-heading"><div><div className="eyebrow">REQUEST HISTORY</div><h2>Booking requests</h2></div><button className="small-primary" onClick={() => setPage("New Booking")}>+ New booking</button></div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Resource</th><th>Booked for</th><th>Time</th><th>Purpose</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {bookings.map(b => (
                    <tr key={b.booking_id}>
                      <td><b>{b.resource_name}</b><small>{b.location_name}</small></td>
                      <td>{new Date(b.booking_date).toLocaleDateString()}</td>
                      <td>{String(b.start_time).slice(0,5)} – {String(b.end_time).slice(0,5)}</td>
                      <td>{b.purpose}</td>
                      <td><span className={`status ${b.status.toLowerCase()}`}>{b.status}</span></td>
                      <td>{b.status === "Pending" ? <div className="action-buttons"><button onClick={() => changeStatus(b.booking_id,"Approved")}>Approve</button><button onClick={() => changeStatus(b.booking_id,"Rejected")}>Reject</button></div> : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {bookings.length === 0 && <p className="empty">No booking requests yet. Create your first booking.</p>}
          </section>
        )}
        <footer>Smart Campus Resource & Lab Booking System <span>•</span> DBMS Capstone Project</footer>
      </main>
    </div>
  );
}

function Stat({ title, value, note }) {
  return <div className="stat-card"><div className="stat-top"><span>{title}</span><span className="stat-dot"></span></div><strong>{value}</strong><small>{note}</small></div>;
}
