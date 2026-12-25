/** A person or a customer as two letters on a tinted circle. */
export function Initials({ name }: { name: string }) {
  const letters = name.split(" ").slice(0, 2).map((word) => word[0]).join("");
  return <span className="initials" aria-hidden>{letters}</span>;
}
