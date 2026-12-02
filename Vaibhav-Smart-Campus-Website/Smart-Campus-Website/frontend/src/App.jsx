import React, { useEffect, useState } from "react";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
const TOKEN_KEY = "smart-campus-token";
const DEMO_PASSWORD = "Campus@123";
const roleGroups = {
  reviewers: ["Faculty", "Coordinator", "Department Admin"],
  maintainers: ["Maintenance Staff", "Coordinator", "Department Admin"],
  resourceManagers: ["Coordinator", "Department Admin"]
};
const demoAccounts = [
  ["Student", "vaibhav.student@example.com"],
  ["Faculty", "faculty@example.com"],
  ["Coordinator", "coordinator@example.com"],
  ["Department Admin", "admin@example.com"],
  ["Maintenance Staff", "maintenance@example.com"],
  ["Management", "management@example.com"]
];

export default function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY) || "");
  const [user, setUser] = useState(null);
  const [page, setPage] = useState("Dashboard");
  const [dashboard, setDashboard] = useState({ resources: 0, pending: 0, approved: 0, users: 0 });
  const [resources, setResources] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [maintenance, setMaintenance] = useState([]);
  const [resourceOptions, setResourceOptions] = useState({ types: [], locations: [] });
  const [reports, setReports] = useState(null);
  const [message, setMessage] = useState("");
  const [login, setLogin] = useState({ email: "", password: "" });
  const [bookingForm, setBookingForm] = useState({
    resource_id: "",
    booking_date: "",
    start_time: "10:00",
    end_time: "11:00",
    purpose: ""
  });
  const [resourceForm, setResourceForm] = useState({ resource_name: "", type_id: "", location_id: "" });
  const [maintenanceForm, setMaintenanceForm] = useState({ resource_id: "", issue_description: "" });

  async function request(path, options = {}, authToken = token) {
    const response = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...options.headers
      }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 && authToken) logout();
      throw new Error(data.message || "The request could not be completed.");
    }
    return data;
  }

  function logout() {
    sessionStorage.removeItem(TOKEN_KEY);
    setToken("");
    setUser(null);
    setBookings([]);
    setMaintenance([]);
    setReports(null);
    setPage("Dashboard");
  }

  async function loadData(activeUser, activeToken) {
    const role = activeUser.role_name;
    const canSeeResources = role !== "Management";
    const canSeeBookings = ["Student", "Faculty", "Coordinator", "Department Admin"].includes(role);
    const canSeeMaintenance = roleGroups.maintainers.includes(role);
    const canSeeResourceOptions = roleGroups.resourceManagers.includes(role);

    const [dashboardData, resourceData, bookingData, maintenanceData, optionsData, reportData] = await Promise.all([
      request("/dashboard", {}, activeToken),
      canSeeResources ? request("/resources", {}, activeToken) : Promise.resolve([]),
      canSeeBookings ? request("/bookings", {}, activeToken) : Promise.resolve([]),
      canSeeMaintenance ? request("/maintenance", {}, activeToken) : Promise.resolve([]),
      canSeeResourceOptions ? request("/resource-options", {}, activeToken) : Promise.resolve({ types: [], locations: [] }),
      role === "Management" ? request("/reports", {}, activeToken) : Promise.resolve(null)
    ]);
    setDashboard(dashboardData);
    setResources(resourceData);
    setBookings(bookingData);
    setMaintenance(maintenanceData);
    setResourceOptions(optionsData);
    setReports(reportData);
  }

  useEffect(() => {
    if (!token) {
      setUser(null);
      return;
    }
    let active = true;
    async function restoreSession() {
      try {
        const data = await request("/auth/me", {}, token);
        if (!active) return;
        setUser(data.user);
        await loadData(data.user, token);
      } catch (error) {
        if (active) setMessage(error.message);
      }
    }
    restoreSession();
    return () => { active = false; };
  }, [token]);

  async function submitLogin(event) {
    event.preventDefault();
    setMessage("");
    try {
      const data = await request("/auth/login", {
        method: "POST",
        body: JSON.stringify(login)
      }, "");
      sessionStorage.setItem(TOKEN_KEY, data.token);
      setUser(data.user);
      setToken(data.token);
      setLogin({ email: "", password: "" });
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function refresh() {
    if (user && token) await loadData(user, token);
  }

  async function createBooking(event) {
    event.preventDefault();
    setMessage("");
    try {
      const data = await request("/bookings", {
        method: "POST",
        body: JSON.stringify(bookingForm)
      });
      setMessage(data.message);
      setBookingForm({ resource_id: "", booking_date: "", start_time: "10:00", end_time: "11:00", purpose: "" });
      await refresh();
      setPage("Bookings");
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function reviewBooking(id, status) {
    try {
      const data = await request(`/bookings/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      setMessage(data.message);
      await refresh();
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function cancelBooking(id) {
    try {
      const data = await request(`/bookings/${id}/cancel`, {
        method: "PATCH",
        body: JSON.stringify({ reason: "Cancelled by requester" })
      });
      setMessage(data.message);
      await refresh();
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function addResource(event) {
    event.preventDefault();
    try {
      const data = await request("/resources", {
        method: "POST",
        body: JSON.stringify(resourceForm)
      });
      setMessage(data.message);
      setResourceForm({ resource_name: "", type_id: "", location_id: "" });
      await refresh();
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function changeResourceStatus(id, status) {
    try {
      const data = await request(`/resources/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      setMessage(data.message);
      await refresh();
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function createMaintenance(event) {
    event.preventDefault();
    try {
      const data = await request("/maintenance", {
        method: "POST",
        body: JSON.stringify(maintenanceForm)
      });
      setMessage(data.message);
      setMaintenanceForm({ resource_id: "", issue_description: "" });
      await refresh();
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function updateMaintenance(id, status) {
    try {
      const data = await request(`/maintenance/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      setMessage(data.message);
      await refresh();
    } catch (error) {
      setMessage(error.message);
    }
  }

  if (!user) {
    return (
      <div className="login-shell">
        <section className="login-card">
          <div className="brand-title">Smart Campus</div>
          <div className="eyebrow">RESOURCE & LAB BOOKING</div>
          <h1>Sign in to your campus</h1>
          <p className="muted">Your account role controls which campus tools and records you can access.</p>
          {message && <div className="message">{message}</div>}
          <form className="booking-form" onSubmit={submitLogin}>
            <label>Email
              <input type="email" autoComplete="username" value={login.email} onChange={event => setLogin({ ...login, email: event.target.value })} required />
            </label>
            <label>Password
              <input type="password" autoComplete="current-password" value={login.password} onChange={event => setLogin({ ...login, password: event.target.value })} required />
            </label>
            <button className="primary-btn submit-btn" type="submit">Sign in <span>→</span></button>
          </form>
          <div className="demo-logins">
            <b>Local demo accounts</b>
            <small>All use password: <code>{DEMO_PASSWORD}</code></small>
            <div className="demo-account-grid">
              {demoAccounts.map(([role, email]) => (
                <button key={email} type="button" onClick={() => setLogin({ email, password: DEMO_PASSWORD })}>
                  {role}<small>{email}</small>
                </button>
              ))}
            </div>
          </div>
          <p className="login-warning">Demo credentials are for local coursework only. Change them before any real deployment.</p>
        </section>
      </div>
    );
  }

  const role = user.role_name;
  const canBook = ["Student", "Faculty"].includes(role);
  const canReview = roleGroups.reviewers.includes(role);
  const canManageResource = roleGroups.resourceManagers.includes(role);
  const canMaintain = roleGroups.maintainers.includes(role);
  const navItems = [
    "Dashboard",
    ...(role !== "Management" ? ["Resources"] : []),
    ...(canBook ? ["New Booking"] : []),
    ...(["Student", "Faculty", "Coordinator", "Department Admin"].includes(role) ? ["Bookings"] : []),
    ...(canMaintain ? ["Maintenance"] : []),
    ...(role === "Management" ? ["Analytics"] : [])
  ];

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
              <span>{item === "Dashboard" ? "▦" : item === "Resources" ? "▣" : item === "New Booking" ? "+" : item === "Maintenance" ? "⚒" : item === "Analytics" ? "▤" : "☷"}</span>
              {item}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">{role}<br /><small>Department {user.dept_id}</small></div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div>
            <div className="eyebrow">CAMPUS RESOURCE PORTAL</div>
            <h1>{page}</h1>
          </div>
          <div className="account-controls">
            <div className="user-chip">
              <span className="avatar">{user.full_name.split(/\s+/).map(part => part[0]).join("").slice(0, 2).toUpperCase()}</span>
              <span>{user.full_name}<small>{role}</small></span>
            </div>
            <button className="logout-btn" onClick={logout}>Sign out</button>
          </div>
        </header>

        {message && <div className="message">{message}<button onClick={() => setMessage("")}>×</button></div>}

        {page === "Dashboard" && (
          <>
            <section className="welcome">
              <div>
                <div className="eyebrow light">SIGNED IN AS {role.toUpperCase()}</div>
                <h2>{role === "Management" ? "Campus activity at a glance." : role === "Maintenance Staff" ? "Keep campus equipment running." : "Manage campus resources with the right access."}</h2>
                <p>{role === "Management" ? "This account has read-only access to institution-wide analytics." : `Your ${role} permissions determine which records and actions are available.`}</p>
                {canBook && <button className="primary-btn" onClick={() => setPage("New Booking")}>Create a booking <span>→</span></button>}
              </div>
              <div className="welcome-art">
                <div className="campus-photo">
                  <img src="https://www.krmangalam.edu.in/img/modules/home/visit/campus-visit.webp" alt="K.R. Mangalam University campus" />
                </div>
                <div className="art-label">K.R. MANGALAM UNIVERSITY</div>
              </div>
            </section>
            <section className="stats-grid">
              <Stat title="Resources" value={dashboard.resources} note="Campus facilities" />
              <Stat title={role === "Maintenance Staff" ? "Open Tickets" : "Pending"} value={dashboard.pending} note={role === "Maintenance Staff" ? "In your department" : "Requests in your scope"} />
              {role !== "Maintenance Staff" && <Stat title="Approved" value={dashboard.approved} note="Bookings in your scope" />}
              {role === "Management" && <Stat title="Registered Users" value={dashboard.users} note="Campus members" />}
            </section>
            <section className="section-heading"><div><div className="eyebrow">YOUR WORKSPACE</div><h2>Available actions</h2></div></section>
            <div className="quick-grid">
              {role !== "Management" && <button className="quick-card" onClick={() => setPage("Resources")}><span className="quick-icon">▣</span><b>Explore resources</b><small>{canManageResource ? "View and manage department resources" : "View available campus resources"}</small><span className="arrow">↗</span></button>}
              {canBook && <button className="quick-card" onClick={() => setPage("New Booking")}><span className="quick-icon orange">＋</span><b>Book a resource</b><small>Submit a request for approval</small><span className="arrow">↗</span></button>}
              {["Student", "Faculty", "Coordinator", "Department Admin"].includes(role) && <button className="quick-card" onClick={() => setPage("Bookings")}><span className="quick-icon purple">☷</span><b>Bookings</b><small>{canReview ? "Review department requests" : "View your requests"}</small><span className="arrow">↗</span></button>}
              {canMaintain && <button className="quick-card" onClick={() => setPage("Maintenance")}><span className="quick-icon orange">⚒</span><b>Maintenance</b><small>Manage equipment tickets in your department</small><span className="arrow">↗</span></button>}
              {role === "Management" && <button className="quick-card" onClick={() => setPage("Analytics")}><span className="quick-icon purple">▤</span><b>Analytics</b><small>Read institution-wide reports</small><span className="arrow">↗</span></button>}
            </div>
          </>
        )}

        {page === "Resources" && (
          <section className="content-card">
            <div className="section-heading"><div><div className="eyebrow">CAMPUS DIRECTORY</div><h2>{canManageResource ? "Department resources" : "Available resources"}</h2></div><span className="count-pill">{resources.length} resources</span></div>
            {canManageResource && (
              <form className="inline-form" onSubmit={addResource}>
                <label>Resource name<input value={resourceForm.resource_name} onChange={event => setResourceForm({ ...resourceForm, resource_name: event.target.value })} required /></label>
                <label>Type<select value={resourceForm.type_id} onChange={event => setResourceForm({ ...resourceForm, type_id: event.target.value })} required><option value="">Select type</option>{resourceOptions.types.map(type => <option key={type.type_id} value={type.type_id}>{type.type_name}</option>)}</select></label>
                <label>Location<select value={resourceForm.location_id} onChange={event => setResourceForm({ ...resourceForm, location_id: event.target.value })} required><option value="">Select location</option>{resourceOptions.locations.map(location => <option key={location.location_id} value={location.location_id}>{location.location_name}</option>)}</select></label>
                <button className="small-primary" type="submit">Add resource</button>
              </form>
            )}
            <div className="resource-grid">
              {resources.map(resource => (
                <article className="resource-card" key={resource.resource_id}>
                  <div className="resource-icon">{resource.type_name?.toLowerCase().includes("lab") ? "⌘" : "▣"}</div>
                  <div className="resource-type">{resource.type_name || "CAMPUS RESOURCE"}</div>
                  <h3>{resource.resource_name}</h3>
                  <p>{resource.location_name}</p>
                  <div className="resource-footer">
                    <span className={`status ${resource.status === "Available" ? "available" : "unavailable"}`}>{resource.status}</span>
                    {canBook && resource.status === "Available" && <button onClick={() => { setBookingForm({ ...bookingForm, resource_id: String(resource.resource_id) }); setPage("New Booking"); }}>Book →</button>}
                    {canManageResource && <select aria-label={`Set status for ${resource.resource_name}`} value={resource.status} onChange={event => changeResourceStatus(resource.resource_id, event.target.value)}><option>Available</option><option>Unavailable</option></select>}
                  </div>
                </article>
              ))}
            </div>
            {resources.length === 0 && <p className="empty">No resources found in your access scope.</p>}
          </section>
        )}

        {page === "New Booking" && canBook && (
          <section className="content-card form-card">
            <div className="eyebrow">BOOK A CAMPUS FACILITY</div>
            <h2>New booking request</h2>
            <p className="muted">Choose an available resource. Requests are recorded under your account.</p>
            <form onSubmit={createBooking} className="booking-form">
              <label>Choose resource
                <select name="resource_id" value={bookingForm.resource_id} onChange={event => setBookingForm({ ...bookingForm, resource_id: event.target.value })} required>
                  <option value="">Select a resource</option>
                  {resources.filter(resource => resource.status === "Available").map(resource => <option key={resource.resource_id} value={resource.resource_id}>{resource.resource_name} — {resource.location_name}</option>)}
                </select>
              </label>
              <label>Booking date<input type="date" name="booking_date" value={bookingForm.booking_date} onChange={event => setBookingForm({ ...bookingForm, booking_date: event.target.value })} min={new Date().toLocaleDateString("en-CA")} required /></label>
              <div className="form-row">
                <label>Start time<input type="time" name="start_time" value={bookingForm.start_time} onChange={event => setBookingForm({ ...bookingForm, start_time: event.target.value })} required /></label>
                <label>End time<input type="time" name="end_time" value={bookingForm.end_time} onChange={event => setBookingForm({ ...bookingForm, end_time: event.target.value })} required /></label>
              </div>
              <label>Purpose of booking<textarea name="purpose" rows="3" value={bookingForm.purpose} onChange={event => setBookingForm({ ...bookingForm, purpose: event.target.value })} placeholder="Describe what you need the resource for" required /></label>
              <button className="primary-btn submit-btn" type="submit">Submit request <span>→</span></button>
            </form>
          </section>
        )}

        {page === "Bookings" && (
          <section className="content-card">
            <div className="section-heading">
              <div><div className="eyebrow">{canReview ? "DEPARTMENT WORKFLOW" : "YOUR REQUEST HISTORY"}</div><h2>{canReview ? "Bookings in your department" : "Your booking requests"}</h2></div>
              {canBook && <button className="small-primary" onClick={() => setPage("New Booking")}>+ New booking</button>}
            </div>
            <div className="table-wrap">
              <table>
                <thead><tr>{canReview && <th>Requester</th>}<th>Resource</th><th>Booked for</th><th>Time</th><th>Purpose</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {bookings.map(booking => (
                    <tr key={booking.booking_id}>
                      {canReview && <td>{booking.requester_name}</td>}
                      <td><b>{booking.resource_name}</b><small>{booking.location_name}</small></td>
                      <td>{new Date(booking.booking_date).toLocaleDateString()}</td>
                      <td>{String(booking.start_time).slice(0, 5)} – {String(booking.end_time).slice(0, 5)}</td>
                      <td>{booking.purpose}</td>
                      <td><span className={`status ${booking.status.toLowerCase()}`}>{booking.status}</span></td>
                      <td>
                        {canReview && booking.status === "Pending" && booking.user_id !== user.user_id
                          ? <div className="action-buttons"><button onClick={() => reviewBooking(booking.booking_id, "Approved")}>Approve</button><button onClick={() => reviewBooking(booking.booking_id, "Rejected")}>Reject</button></div>
                          : canBook && booking.user_id === user.user_id && ["Pending", "Approved"].includes(booking.status)
                            ? <button className="table-action-danger" onClick={() => cancelBooking(booking.booking_id)}>Cancel</button>
                            : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {bookings.length === 0 && <p className="empty">No bookings are visible for this account yet.</p>}
          </section>
        )}

        {page === "Maintenance" && canMaintain && (
          <section className="content-card">
            <div className="section-heading"><div><div className="eyebrow">DEPARTMENT OPERATIONS</div><h2>Maintenance tickets</h2></div><span className="count-pill">{maintenance.length} tickets</span></div>
            <form className="inline-form" onSubmit={createMaintenance}>
              <label>Resource<select value={maintenanceForm.resource_id} onChange={event => setMaintenanceForm({ ...maintenanceForm, resource_id: event.target.value })} required><option value="">Select resource</option>{resources.map(resource => <option key={resource.resource_id} value={resource.resource_id}>{resource.resource_name}</option>)}</select></label>
              <label>Issue description<input value={maintenanceForm.issue_description} onChange={event => setMaintenanceForm({ ...maintenanceForm, issue_description: event.target.value })} required /></label>
              <button className="small-primary" type="submit">Create ticket</button>
            </form>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Resource</th><th>Issue</th><th>Reported by</th><th>Reported</th><th>Status</th><th>Update</th></tr></thead>
                <tbody>{maintenance.map(ticket => (
                  <tr key={ticket.maintenance_id}>
                    <td><b>{ticket.resource_name}</b><small>{ticket.location_name}</small></td>
                    <td>{ticket.issue_description}</td><td>{ticket.reported_by}</td>
                    <td>{new Date(ticket.reported_at).toLocaleDateString()}</td>
                    <td><span className={`status ${ticket.status === "Resolved" ? "approved" : "pending"}`}>{ticket.status}</span></td>
                    <td><select value={ticket.status} onChange={event => updateMaintenance(ticket.maintenance_id, event.target.value)}><option>Open</option><option>In Progress</option><option>Resolved</option></select></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            {maintenance.length === 0 && <p className="empty">No maintenance tickets in your department.</p>}
          </section>
        )}

        {page === "Analytics" && role === "Management" && reports && (
          <section className="content-card">
            <div className="section-heading"><div><div className="eyebrow">READ-ONLY REPORTING</div><h2>Institution-wide analytics</h2></div></div>
            <section className="stats-grid report-stats">
              <Stat title="All bookings" value={reports.totals.bookings || 0} note="Across departments" />
              <Stat title="Pending" value={reports.totals.pending || 0} note="Awaiting review" />
              <Stat title="Approved" value={reports.totals.approved || 0} note="Approved bookings" />
              <Stat title="Cancelled" value={reports.totals.cancelled || 0} note="Cancelled bookings" />
            </section>
            <h3>Bookings by department</h3>
            <div className="table-wrap"><table><thead><tr><th>Department</th><th>Total bookings</th><th>Approved</th></tr></thead><tbody>
              {reports.departments.map(department => <tr key={department.dept_name}><td>{department.dept_name}</td><td>{department.bookings || 0}</td><td>{department.approved || 0}</td></tr>)}
            </tbody></table></div>
          </section>
        )}

        <footer>Smart Campus Resource & Lab Booking System <span>•</span> Role-secured DBMS Capstone</footer>
      </main>
    </div>
  );
}

function Stat({ title, value, note }) {
  return <div className="stat-card"><div className="stat-top"><span>{title}</span><span className="stat-dot"></span></div><strong>{value}</strong><small>{note}</small></div>;
}
