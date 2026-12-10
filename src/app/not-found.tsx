import Link from "next/link";

export default function NotFound() {
  return (
    <div className="wrap grid justify-items-center py-32 text-center">
      <p className="eyebrow">404</p>
      <h1 className="display mt-4">Nothing at this address.</h1>
      <p className="mt-4 text-mute">Not a page, at least. On chain, try the address check.</p>
      <div className="mt-8 flex gap-3">
        <Link className="pill pill-white" href="/">Home</Link>
        <Link className="pill pill-line" href="/address">Check an address</Link>
      </div>
    </div>
  );
}
