/** The app's mark: a small motor neuron (soma, dendrites, a myelinated axon) drawn in ink. */
export default function BrandMark({ className = "brand-mark" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
      strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9.5 8.5 6 4.5M6 4.5 4 5M6 4.5l.5-2.2M12.5 7.6 14 3.2m0 0 1.8-.8M14 3.2l-1-1.4M14.6 10.4l4.6-1.6m0 0 1.6 1M19.2 8.8l.6-1.8M9 11.6l-4.6.8m0 0-1.6-1.2" />
      <circle cx="11.8" cy="10.6" r="3" fill="currentColor" stroke="none" />
      <path d="M12.6 13.6c.6 2.2 1.8 3.6 3.6 4.6" />
      <path d="m16.6 18.4 1.4 1.4m.8.8 1.4 1.4" stroke="#d92d20" strokeWidth="2.4" />
      <circle cx="11.8" cy="10.6" r="1.2" fill="#d92d20" stroke="none" />
    </svg>
  );
}
