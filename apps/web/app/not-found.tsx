import Link from "next/link";
export default function NotFound() {
  return <div className="mx-auto max-w-md py-12 text-center"><h1 className="mb-2">This page doesn&apos;t exist</h1><p className="mb-6 text-muted">The link may be incomplete. If someone sent it to you, copy all of it and try again.</p><Link className="link" href="/">Go to the start page</Link></div>;
}
