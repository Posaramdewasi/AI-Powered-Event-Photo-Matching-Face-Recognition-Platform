export default function ImageBackground({ children }) {
  return (
    <div className="relative min-h-screen bg-obsidian text-ivory overflow-x-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-70"
        style={{
          background:
            "radial-gradient(circle at 18% 12%, rgba(201, 168, 103, 0.08), transparent 45%), radial-gradient(circle at 85% 80%, rgba(201, 168, 103, 0.05), transparent 40%)",
        }}
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
}

