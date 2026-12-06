import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import apiClient from "../api/apiClient";

export const Unsubscribe = () => {
  const { token } = useParams();
  const [state, setState] = useState("working");

  useEffect(() => {
    apiClient.post("/people/unsubscribe", { token }).then(() => setState("done")).catch(() => setState("bad"));
  }, [token]);

  return (
    <div className="max-w-page mx-auto px-5 md:px-8 py-28 text-center">
      <p className="eyebrow mb-4">Updates</p>
      <h1 className="font-display text-3xl font-semibold">
        {state === "working" ? "One moment…" : state === "done" ? "You are unsubscribed" : "This link is not valid"}
      </h1>
      <p className="text-dim mt-4">
        {state === "done" ? "We will not email you updates again." : state === "bad" ? "It may have been mistyped or already used." : ""}
      </p>
    </div>
  );
};
