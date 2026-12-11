export function Quickstart() {
  return (
    <section className="quickstart">
      <div>
        <div className="eyebrow">Your first request</div>
        <h2>Make yourself at home.</h2>
        <p>
          Install the client in your server application. Read the response from <code>data</code>.
        </p>
        <a href="/docs/http-api/">Read the API reference ↗</a>
      </div>
      <pre>
        <code>{`import { createClient } from '@linkoi/client'

const linkoi = createClient({
  apiKey: process.env.LINKOI_API_KEY,
})

const { data } = await linkoi.resolve(
  'https://example.com'
)`}</code>
      </pre>
    </section>
  );
}
