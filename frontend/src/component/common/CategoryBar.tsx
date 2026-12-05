import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

export default function CategoryBar({ categories, query }: { categories: string[]; query: string }) {
  const viewport = useRef<HTMLDivElement>(null);
  const id = useId();
  const [edges, setEdges] = useState({ left: false, right: false });
  const activeCategory = new URLSearchParams(query).get("category") ?? "All";

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const update = () => {
      const left = element.scrollLeft > 1;
      const right = element.scrollLeft + element.clientWidth < element.scrollWidth - 1;
      setEdges((previous) => previous.left === left && previous.right === right ? previous : { left, right });
    };

    const active = element.querySelector('[aria-current="page"]');
    if (active) {
      const bounds = element.getBoundingClientRect();
      const selected = active.getBoundingClientRect();
      if (selected.left < bounds.left) element.scrollLeft += selected.left - bounds.left;
      else if (selected.right > bounds.right) element.scrollLeft += selected.right - bounds.right;
    }

    update();
    element.addEventListener("scroll", update, { passive: true });
    const resize = new ResizeObserver(update);
    resize.observe(element);
    for (const link of element.children) resize.observe(link);
    return () => {
      element.removeEventListener("scroll", update);
      resize.disconnect();
    };
  }, [activeCategory, categories]);

  function move(direction: -1 | 1) {
    const element = viewport.current;
    if (!element) return;
    element.scrollBy({
      left: direction * Math.max(1, element.clientWidth * .75),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }

  return (
    <nav className="category-strip" aria-label="Video categories">
      <button type="button" className="category-arrow" aria-label="Previous categories" aria-controls={id} disabled={!edges.left} onClick={() => move(-1)}><ChevronLeft size={18} aria-hidden="true" /></button>
      <div ref={viewport} id={id} className="category-viewport">
        {categories.map((category) => {
          const next = new URLSearchParams(query);
          next.delete("cursor");
          if (category === "All") next.delete("category");
          else next.set("category", category);
          return <Link key={category} href={next.size ? "/?" + next : "/"} aria-current={activeCategory === category ? "page" : undefined}>{category}</Link>;
        })}
      </div>
      <button type="button" className="category-arrow" aria-label="Next categories" aria-controls={id} disabled={!edges.right} onClick={() => move(1)}><ChevronRight size={18} aria-hidden="true" /></button>
    </nav>
  );
}
