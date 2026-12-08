/** Submit button of the log out form: an icon on phones (room for the bell), the word from sm up. */
export function LogoutButton({ label }: { label: string }) {
  return (
    <button
      type="submit"
      aria-label={label}
      title={label}
      className="inline-flex h-10 min-w-10 items-center justify-center whitespace-nowrap rounded-[14px] text-sm font-medium text-fg hover:bg-accent-soft sm:px-3"
    >
      <svg
        viewBox="0 0 24 24"
        className="size-5 sm:hidden"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M14 4H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h8M10 12h10m-3-3.500 3.500 3.500-3.500 3.500" />
      </svg>
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
