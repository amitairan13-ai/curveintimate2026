import type { Metadata } from "next";
import { WishlistView } from "@/components/favourites/wishlist-view";

export const metadata: Metadata = { title: "My favourites", robots: { index: false, follow: false } };

export default function WishlistPage() {
  return (
    <div className="container-page py-12 sm:py-16">
      <p className="eyebrow">Saved for later</p>
      <h1 className="mt-2 font-serif text-5xl text-wine">My favourites</h1>
      <WishlistView />
    </div>
  );
}
