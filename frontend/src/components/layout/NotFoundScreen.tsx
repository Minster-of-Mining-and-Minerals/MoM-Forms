/** The "page not found" page: closed or unknown forms, the bare address and missing files. */
export default function NotFoundScreen() {
  return (
    <main
      lang="en"
      className="flex min-h-screen flex-col items-center bg-primary bg-[url('/images/hero-bg-contours.svg')] bg-cover bg-center px-6 py-8 text-center font-sans text-white"
    >
      <p className="text-sm font-semibold tracking-wide text-slate-200">Ministry of Mines</p>

      <div className="flex flex-1 flex-col items-center justify-center pb-10">
        {/* The ministry's ring stands for the zero */}
        <p role="img" aria-label="404" className="flex items-center justify-center gap-2 text-[7.5rem] font-bold leading-none text-golden-bright sm:gap-4 sm:text-[12rem]">
          <span aria-hidden>4</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-only.png" alt="" width={168} height={168} className="h-[6.25rem] w-[6.25rem] object-contain sm:h-[10.5rem] sm:w-[10.5rem]" />
          <span aria-hidden>4</span>
        </p>
        <h1 className="mt-8 text-3xl font-bold sm:text-4xl">Page not found</h1>
        <p className="mt-4 max-w-md text-base leading-relaxed text-slate-200 sm:text-lg">
          This page doesn&apos;t exist or is no longer available. Check that you have the correct link.
        </p>
      </div>
    </main>
  );
}
