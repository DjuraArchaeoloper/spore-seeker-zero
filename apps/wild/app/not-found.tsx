import Link from "next/link";
import { Icon } from "./Icons";

export default function NotFound() {
  return <main className="wrap registry">
    <div className="route-message">
      <h1>Trail not found</h1>
      <p>This page may have moved or the explorer may have made it private.</p>
      <Link href="/" className="primary">Return to the Wilds <Icon name="forward" size={18} /></Link>
    </div>
  </main>;
}
