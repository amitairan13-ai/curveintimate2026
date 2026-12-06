import type { Metadata } from "next";
import { BagView } from "@/components/cart/bag-view";

export const metadata: Metadata = { title: "Your bag", robots: { index: false } };

export default function BagPage() {
  return (
    <div className="container-page py-10 sm:py-14">
      <h1 className="font-serif text-4xl text-wine sm:text-5xl">Your bag</h1>
      <BagView />
    </div>
  );
}
