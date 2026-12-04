import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Camera, LogOut, Menu, Shield, User, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate("/login");
  };

  const navLinkClass = (path) =>
    `text-sm tracking-wide transition-colors ${
      location.pathname === path
        ? "text-gold font-medium"
        : "text-stone hover:text-ivory"
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-hairline bg-obsidian/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <Link
          to="/"
          className="flex items-center gap-2.5 text-ivory hover:opacity-90 transition-opacity min-w-0"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-gold/40 bg-surface text-gold">
            <Camera className="h-4 w-4" />
          </span>
          <span className="font-display text-lg sm:text-xl font-semibold tracking-wide leading-tight truncate max-w-[230px] sm:max-w-[340px] lg:max-w-none">
            AI-Powered Event Photo Matching &amp; Face Recognition Platform
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-7">
          {isAuthenticated ? (
            <>
              <Link to="/" className={navLinkClass("/")}>
                Gallery Concierge
              </Link>
              <Link to="/join" className={navLinkClass("/join")}>
                Join Event
              </Link>
              {(user?.role === "organizer" || user?.role === "super_admin") && (
                <Link to="/organizer" className={navLinkClass("/organizer")}>
                  Organizer Studio
                </Link>
              )}
              {user?.role === "super_admin" && (
                <Link
                  to="/super-admin"
                  className={`flex items-center gap-1.5 ${navLinkClass("/super-admin")}`}
                >
                  <Shield className="h-3.5 w-3.5 text-gold" />
                  Super Admin
                </Link>
              )}
              <Link
                to="/profile"
                className={`flex items-center gap-1.5 ${navLinkClass("/profile")}`}
              >
                <User className="h-3.5 w-3.5" />
                {user?.full_name?.split(" ")[0] || "Profile"}
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-1.5 rounded-full border border-hairline px-3.5 py-1.5 text-xs uppercase tracking-wider text-stone hover:border-gold/50 hover:text-ivory transition-colors"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </>
          ) : (
            <>
              <Link to="/join" className={navLinkClass("/join")}>
                Join Event
              </Link>
              <Link to="/request-access" className={navLinkClass("/request-access")}>
                For Organizers
              </Link>
              <Link to="/login" className={navLinkClass("/login")}>
                Sign In
              </Link>
              <Link
                to="/signup"
                className="rounded-full border border-gold bg-gold/10 px-4 py-1.5 text-xs font-medium uppercase tracking-wider text-gold hover:bg-gold hover:text-obsidian transition-colors"
              >
                Create Face Profile
              </Link>
            </>
          )}
        </nav>

        {/* Mobile Toggle */}
        <button
          type="button"
          aria-label="Toggle Menu"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="md:hidden rounded-lg border border-hairline p-2 text-stone hover:text-ivory"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-hairline bg-surface px-4 py-4 space-y-3">
          {isAuthenticated ? (
            <>
              <Link
                to="/"
                onClick={() => setMobileOpen(false)}
                className="block py-1.5 text-sm text-ivory"
              >
                Gallery Concierge
              </Link>
              <Link
                to="/join"
                onClick={() => setMobileOpen(false)}
                className="block py-1.5 text-sm text-ivory"
              >
                Join Event
              </Link>
              {(user?.role === "organizer" || user?.role === "super_admin") && (
                <Link
                  to="/organizer"
                  onClick={() => setMobileOpen(false)}
                  className="block py-1.5 text-sm text-gold"
                >
                  Organizer Studio
                </Link>
              )}
              {user?.role === "super_admin" && (
                <Link
                  to="/super-admin"
                  onClick={() => setMobileOpen(false)}
                  className="block py-1.5 text-sm text-gold"
                >
                  Super Admin
                </Link>
              )}
              <Link
                to="/profile"
                onClick={() => setMobileOpen(false)}
                className="block py-1.5 text-sm text-ivory"
              >
                Profile & Face ID
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full rounded-lg border border-hairline py-2 text-xs uppercase tracking-wider text-stone hover:text-ivory"
              >
                Sign Out
              </button>
            </>
          ) : (
            <>
              <Link
                to="/join"
                onClick={() => setMobileOpen(false)}
                className="block py-1.5 text-sm text-ivory"
              >
                Join Event
              </Link>
              <Link
                to="/request-access"
                onClick={() => setMobileOpen(false)}
                className="block py-1.5 text-sm text-ivory"
              >
                For Organizers
              </Link>
              <Link
                to="/login"
                onClick={() => setMobileOpen(false)}
                className="block py-1.5 text-sm text-ivory"
              >
                Sign In
              </Link>
              <Link
                to="/signup"
                onClick={() => setMobileOpen(false)}
                className="block rounded-lg border border-gold bg-gold/10 py-2 text-center text-sm text-gold"
              >
                Create Face Profile
              </Link>
            </>
          )}
        </div>
      )}
    </header>
  );
}

