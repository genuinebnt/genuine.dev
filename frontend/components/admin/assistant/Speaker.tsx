/** Who a turn is from, for someone who hears the conversation: its look says it to everyone else. A heading, so they can step from turn to turn. */
export default function Speaker({ role }: { role: "me" | "bot" }) {
  return <h3 className="k-spoken">{role === "me" ? "You asked" : "The assistant answered"}</h3>;
}
