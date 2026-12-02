/** The Ask assistant's small spark icon. */
export function SparkIcon({ size = 18 }: { size?: number }) {
  return (
    <svg className="spark-icon" viewBox="0 0 20 20" width={size} height={size} aria-hidden="true">
      <path
        d="M10 1.8c.5 3.9 2.4 5.9 6.3 6.4-3.9.5-5.8 2.5-6.3 6.4-.5-3.9-2.4-5.9-6.3-6.4 3.9-.5 5.8-2.5 6.3-6.4z"
        fill="currentColor"
      />
      <path d="M15.6 12.6c.2 1.6 1 2.4 2.6 2.6-1.6.2-2.4 1-2.6 2.6-.2-1.6-1-2.4-2.6-2.6 1.6-.2 2.4-1 2.6-2.6z" fill="currentColor" />
    </svg>
  );
}
