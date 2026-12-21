import { FEEDBACK_URL } from "@/lib/config";

export const metadata = { title: "Privacy · Comeback for Hevy" };

export default function Privacy() {
  return (
    <main>
      <header className="top"><a href="/" className="logo">Comeback</a></header>
      <h1>Privacy</h1>
      <ul className="prose">
        <li><strong>Read-only.</strong> Comeback asks Hevy for two scopes: <code>read-workout</code> and <code>read-exercise</code>. It cannot create, edit or delete anything in your account.</li>
        <li><strong>Nothing stored.</strong> There is no database. Your workouts are read when you open the page, analyzed on the server, and only the result is sent to your browser. Nothing is kept afterwards.</li>
        <li><strong>Your sign-in.</strong> Your Hevy access is kept in an encrypted, http-only cookie in your browser for up to 30 days. Click “Disconnect” to delete it at any time. You can also revoke access from your Hevy account.</li>
        <li><strong>No tracking.</strong> No ads, no analytics cookies, no data sold or shared.</li>
        <li><strong>Units.</strong> Your kg/lb choice is saved in your browser only.</li>
      </ul>
      <p>Questions or problems: <a href={FEEDBACK_URL} target="_blank" rel="noreferrer">send feedback</a>.</p>
      <p><a href="/">← Back</a></p>
    </main>
  );
}
