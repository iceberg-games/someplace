"use client";

import { useEffect, useState } from "react";
import { PostCard, type Post } from "@/components/PostCard";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/client";

export default function HomePage() {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const load = () => api("/api/feed").then((data) => setPosts(data.posts)).catch(() => setPosts([]));
  useEffect(() => { load(); }, []);
  return (
    <Shell>
      <div className="stack">
        <h2>Home</h2>
        {!posts ? <p className="muted">Loading</p> : null}
        {posts?.length === 0 ? <p className="muted">Follow people, or open Discover.</p> : null}
        {posts?.map((post) => <PostCard key={post.id} post={post} onChange={load} />)}
      </div>
    </Shell>
  );
}
