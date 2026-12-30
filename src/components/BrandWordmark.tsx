export function BrandWordmark() {
  return (
    <div className="flex items-center gap-3">
      <img
        src="/logo.png"
        alt="Inkposter ninja mascot"
        className="h-12 w-12 shrink-0 rounded-xl border-2 border-[#141413] bg-[#F5F4EF] object-cover shadow-[3px_3px_0_#D62828]"
      />
      <div className="flex flex-col">
        <h1
          className="font-brand inline-flex items-center text-[26px] font-extrabold leading-none tracking-[-0.03em]"
          aria-label="INKPOSTER"
        >
          <span className="rounded-md bg-[#141413] px-1.5 py-0.5 text-[#FFFFFF]">INK</span>
          <span className="relative ml-1 inline-block text-[#D62828]">
            POSTER
            <svg
              viewBox="0 0 112 10"
              fill="none"
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-1.5 left-0 h-2 w-full"
            >
              <path
                d="M2 6.5C28 2.2 76 1.5 110 5.5"
                stroke="#D62828"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
            </svg>
          </span>
        </h1>
        <p className="mt-1.5 font-mono-tabular text-[11px] font-medium text-[#5E5C54]">
          inkposter.razwantanvir.com
        </p>
      </div>
    </div>
  );
}
