"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PostCard, type Post } from "@/components/PostCard";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/client";

export default function DiscoverPage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [users, setUsers] = useState<{ username: string; displayName: string; isSample: boolean }[]>([]);
  const [q, setQ] = useState("");
  const load = () => api("/api/feed?mode=discover").then((data) => setPosts(data.posts));
  useEffect(() => { load(); }, []);
  useEffect(() => {
    api(`/api/users?q=${encodeURIComponent(q)}`).then((data) => setUsers(data.users));
  }, [q]);
  return (
    <Shell>
      <div className="stack">
        <h2>Discover</h2>
        <input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Find people" />
        <div className="row">
          {users.map((user) => (
            <Link key={user.username} className="btn" href={`/u/${user.username}`}>
              {user.displayName} {user.isSample ? "· Sample" : ""}
            </Link>
          ))}
        </div>
        {posts.map((post) => <PostCard key={post.id} post={post} onChange={load} />)}
      </div>
    </Shell>
  );
}
