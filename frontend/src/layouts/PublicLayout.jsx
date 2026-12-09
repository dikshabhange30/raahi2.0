import { Link, Outlet } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Button from '../components/ui/Button';

export default function PublicLayout() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="min-h-screen flex flex-col bg-old-paper text-deep-jamun">
      <header className="sticky top-0 z-30 border-b border-sandstone bg-old-paper/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          {/* Raahi Wordmark */}
          <Link to="/" className="flex items-center gap-2.5 group">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-deep-jamun text-old-paper">
              <Compass className="h-5 w-5 text-muted-haldi" />
            </span>
            <div className="leading-none">
              <span className="font-display text-2xl font-semibold tracking-tight text-deep-jamun">
                Raahi
              </span>
              <span className="block text-[10px] uppercase tracking-widest text-coffee-brown">
                City &amp; Community
              </span>
            </div>
          </Link>

          {/* Editorial Nav Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-coffee-brown">
            <a href="/#discover" className="hover:text-deep-jamun transition-colors">
              Discover
            </a>
            <a href="/#how-it-works" className="hover:text-deep-jamun transition-colors">
              How it works
            </a>
            <a href="/#about" className="hover:text-deep-jamun transition-colors">
              About
            </a>
            <a href="/#safety" className="hover:text-deep-jamun transition-colors">
              Safety
            </a>
          </nav>

          {/* Auth Actions */}
          <div className="flex items-center gap-3">
            {isAuthenticated ? (
              <Link to="/app">
                <Button variant="primary">Open Dashboard</Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost">Log in</Button>
                </Link>
                <Link to="/register">
                  <Button variant="primary">Join Raahi</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-sandstone bg-surface py-10 text-sm text-coffee-brown">
        <div className="mx-auto max-w-6xl space-y-6 px-4 sm:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-display text-lg font-semibold text-deep-jamun">Raahi</p>
              <p className="text-xs text-coffee-brown mt-0.5">
                A place where people find communities, friendships, local connections and a sense of belonging in a new city.
              </p>
            </div>
            <p className="text-xs text-dusty-stone">
              Built with care for students, newcomers &amp; local communities.
            </p>
          </div>

          {/* Public Policy & Contact Links (Required for Razorpay Live KYC) */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-sandstone pt-5 text-xs font-medium text-coffee-brown">
            <Link to="/terms" className="hover:text-terracotta transition-colors">
              Terms &amp; Conditions
            </Link>
            <Link to="/privacy" className="hover:text-terracotta transition-colors">
              Privacy Policy
            </Link>
            <Link to="/refund-policy" className="hover:text-terracotta transition-colors">
              Refund &amp; Cancellation Policy
            </Link>
            <Link to="/guidelines" className="hover:text-terracotta transition-colors">
              Community Guidelines
            </Link>
            <Link to="/contact" className="hover:text-terracotta transition-colors">
              Contact Us
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}