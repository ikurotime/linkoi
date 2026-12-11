export function Login({ onSignIn, busy }: { onSignIn: () => void; busy: boolean }) {
  return (
    <section id="login">
      <div className="eyebrow">A little more behind every link</div>
      <h1>
        Your next idea
        <br />
        starts with a link.
      </h1>
      <p>Create an API key. Turn the URLs in your app into useful metadata.</p>
      <button id="github" className="primary" onClick={onSignIn} disabled={busy}>
        {busy ? 'Opening GitHub…' : 'Continue with GitHub'} <span aria-hidden="true">↗</span>
      </button>
      <p className="small">
        Developer preview · 1,000 requests per month.
        <br />
        No payment details required.
      </p>
    </section>
  );
}
