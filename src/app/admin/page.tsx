"use client";

import { useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/client";

export default function AdminPage() {
  const [items, setItems] = useState<Record<string, string>[]>([]);
  const [reports, setReports] = useState<Record<string, string>[]>([]);
  const [posts, setPosts] = useState<Record<string, string>[]>([]);
  const [error, setError] = useState("");
  const [claim, setClaim] = useState("");

  const load = () => api("/api/admin").then((data) => {
    setItems(data.items);
    setReports(data.reports);
    setPosts(data.posts ?? []);
    setError("");
  }).catch((err) => setError(err.message));

  useEffect(() => { load(); }, []);

  return (
    <Shell>
      <div className="stack">
        <h2>Moderation</h2>
        <p className="muted">Sign in with your own account, then enter the admin claim code to open this page.</p>
        <form className="row" onSubmit={async (event) => {
          event.preventDefault();
          await api("/api/admin", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "claim", claim }) });
          load();
        }}>
          <input value={claim} onChange={(event) => setClaim(event.target.value)} placeholder="Admin claim code" />
          <button className="btn" type="submit">Claim admin</button>
        </form>
        {error ? <p className="danger">{error}</p> : null}
        {items.map((item) => (
          <div key={item.id} className="card stack">
            <strong>@{item.username} · {item.kind} · {item.status}</strong>
            <p>{item.reason}</p>
            <p className="muted">Check one: {item.check_one || "—"} · Check two: {item.check_two || "—"}</p>
            <div className="row">
              <button className="btn primary" type="button" onClick={async () => { await api("/api/admin", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "approve", id: item.id }) }); load(); }}>Approve</button>
              <button className="btn" type="button" onClick={async () => { await api("/api/admin", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "remove", id: item.id }) }); load(); }}>Remove</button>
            </div>
          </div>
        ))}
        <h3>Reports</h3>
        {reports.map((report) => (
          <div key={report.id} className="card stack">
            <strong>@{report.username} reported a {report.target_type}</strong>
            <p>{report.reason}</p>
            <div className="row">
              {report.target_type === "post" ? (
                <button className="btn" type="button" onClick={async () => { await api("/api/admin", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "remove-post", id: report.target_id }) }); load(); }}>Remove post</button>
              ) : null}
              <button className="btn" type="button" onClick={async () => { await api("/api/admin", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "close-report", id: report.id }) }); load(); }}>Close</button>
            </div>
          </div>
        ))}
        <h3>Published posts</h3>
        {posts.map((post) => (
          <div key={post.id} className="card stack">
            <strong>@{post.username}</strong>
            <p>{post.body}</p>
            <button className="btn" type="button" onClick={async () => { await api("/api/admin", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "remove-post", id: post.id }) }); load(); }}>Remove post</button>
          </div>
        ))}
      </div>
    </Shell>
  );
}
