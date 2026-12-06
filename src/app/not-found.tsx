import Link from "next/link";

export default function NotFound() {
  return (
    <div className="container-page py-24 text-center">
      <h1 className="font-serif text-5xl text-wine">Page not found</h1>
      <Link href="/" className="btn-primary mt-8">Go home</Link>
    </div>
  );
}
