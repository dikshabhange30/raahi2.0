import { Link } from 'react-router-dom';
import {
  MapPin,
  Languages,
  ShieldCheck,
  Users,
  MessageCircleQuestion,
  BookOpen,
  ArrowRight,
  PlusCircle,
  Sparkles,
  BarChart3,
  Image as ImageIcon,
} from 'lucide-react';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';

const SAMPLE_COMMUNITIES = [
  {
    city: 'Pune',
    language: 'Hindi & Marathi',
    category: 'Newcomers & Interns',
    name: 'Pune Tech Freshers & PG Guide',
    members: '142 members',
    note: 'Neighborhood advice, tiffin spots, metro routes, and weekend chai meetups.',
  },
  {
    city: 'Bengaluru',
    language: 'Malayalam',
    category: 'Language & Culture',
    name: 'Malayali Readers & Cafe Circle',
    members: '98 members',
    note: 'Book swaps, indie film screenings, and settling into Indiranagar & Koramangala.',
  },
  {
    city: 'Delhi NCR',
    language: 'English & Hindi',
    category: 'Students',
    name: 'North Campus Exam & Hostel Network',
    members: '215 members',
    note: 'Study rooms, library passes, flatmate searches, and peer Q&A.',
  },
];

export default function LandingPage() {
  return (
    <div className="divide-y divide-sandstone">
      {/* HERO SECTION */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
        <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-6">
            <Badge tone="haldi">
              <MapPin className="h-3.5 w-3.5 text-terracotta" />
              Location &amp; Language-Based Communities
            </Badge>

            <h1 className="font-display text-4xl font-semibold tracking-tight text-deep-jamun sm:text-5xl lg:text-6xl leading-[1.12]">
              A new city. <br />
              <span className="text-terracotta">A familiar feeling.</span>
            </h1>

            <p className="max-w-xl text-base sm:text-lg text-coffee-brown leading-relaxed">
              Find your people, join local circles, or start your own community
              so every new city feels a little more like home. Built for
              students, interns, and newcomers navigating unfamiliar streets.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link to="/register">
                <Button variant="primary" className="px-6 py-3 text-base">
                  Find your community
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/register">
                <Button variant="outline" className="px-6 py-3 text-base">
                  <PlusCircle className="h-4 w-4 text-terracotta" />
                  Start a community
                </Button>
              </Link>
            </div>
          </div>

          {/* Editorial Postcard Visual (Non-romantic, culturally rooted) */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-sandstone bg-surface p-6 shadow-sm space-y-5">
              <div className="flex items-center justify-between border-b border-sandstone pb-3">
                <span className="text-xs font-semibold uppercase tracking-widest text-coffee-brown">
                  City Dispatch • Postcard No. 01
                </span>
                <Badge tone="sage">Verified Circle</Badge>
              </div>

              <div className="rounded-xl border border-sandstone bg-old-paper p-5 space-y-3">
                <p className="font-display text-lg font-medium text-deep-jamun">
                  “First week in a new city shouldn&apos;t mean figuring out bus routes,
                  housing, and good food alone.”
                </p>
                <p className="text-sm text-coffee-brown leading-relaxed">
                  Filter local circles by your city and the language you think in.
                  Ask practical questions, join study or hobby groups, or start your
                  own neighborhood circle.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center pt-1">
                <div className="rounded-lg border border-sandstone bg-old-paper/60 p-3">
                  <p className="font-display text-xl font-semibold text-terracotta">City</p>
                  <p className="text-xs text-coffee-brown mt-0.5">Hyper-local circles</p>
                </div>
                <div className="rounded-lg border border-sandstone bg-old-paper/60 p-3">
                  <p className="font-display text-xl font-semibold text-deep-jamun">Bhasha</p>
                  <p className="text-xs text-coffee-brown mt-0.5">Shared languages</p>
                </div>
                <div className="rounded-lg border border-sandstone bg-old-paper/60 p-3">
                  <p className="font-display text-xl font-semibold text-sage-olive">Trust</p>
                  <p className="text-xs text-coffee-brown mt-0.5">Moderated safety</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* HOW RAAHI HELPS */}
      <section id="how-it-works" className="bg-surface/70 py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-10">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
              How Raahi Works
            </p>
            <h2 className="font-display text-3xl font-semibold text-deep-jamun">
              Built for real neighborhoods, campuses, and workplaces.
            </h2>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            <Card className="space-y-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-terracotta/15 text-terracotta">
                <Languages className="h-5 w-5" />
              </div>
              <h3 className="font-display text-xl font-semibold text-deep-jamun">
                Speak Your Language
              </h3>
              <p className="text-sm text-coffee-brown leading-relaxed">
                Connect with people from your home state or speakers of your preferred
                language who already know the ropes in your new city.
              </p>
            </Card>

            <Card className="space-y-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sage-olive/20 text-deep-jamun">
                <MessageCircleQuestion className="h-5 w-5" />
              </div>
              <h3 className="font-display text-xl font-semibold text-deep-jamun">
                Practical Local Help
              </h3>
              <p className="text-sm text-coffee-brown leading-relaxed">
                Get honest recommendations on PGs, libraries, commute shortcuts, and
                send structured help requests when you need one-on-one guidance.
              </p>
            </Card>

            <Card className="space-y-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted-haldi/35 text-deep-jamun">
                <Users className="h-5 w-5" />
              </div>
              <h3 className="font-display text-xl font-semibold text-deep-jamun">
                Join or Lead Circles
              </h3>
              <p className="text-sm text-coffee-brown leading-relaxed">
                One account lets you join up to 6 communities and create up to 4 of your
                own—from weekend book clubs to internship cohorts.
              </p>
            </Card>
          </div>
        </div>
      </section>

      {/* DISCOVER COMMUNITIES PREVIEW */}
      <section id="discover" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 space-y-10">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
              Community Directory
            </p>
            <h2 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
              Circles taking shape across Indian cities
            </h2>
          </div>
          <Link to="/register">
            <Button variant="outline">Explore all communities</Button>
          </Link>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {SAMPLE_COMMUNITIES.map((item) => (
            <Card key={item.name} className="flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <Badge tone="terracotta">{item.city}</Badge>
                  <Badge tone="sage">{item.language}</Badge>
                </div>
                <h3 className="font-display text-xl font-semibold text-deep-jamun">
                  {item.name}
                </h3>
                <p className="text-sm text-coffee-brown leading-relaxed">{item.note}</p>
              </div>
              <div className="flex items-center justify-between border-t border-sandstone pt-3 text-xs text-coffee-brown">
                <span>{item.category}</span>
                <span className="font-medium text-deep-jamun">{item.members}</span>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* CREATE YOUR OWN COMMUNITY (CREATOR MODE) */}
      <section id="create-community" className="bg-surface/70 py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 grid gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-6 space-y-4">
            <Badge tone="terracotta">
              <Sparkles className="h-3.5 w-3.5" />
              Creator Mode Included Free
            </Badge>
            <h2 className="font-display text-3xl font-semibold text-deep-jamun">
              Can&apos;t find your circle? Create one in minutes.
            </h2>
            <p className="text-sm sm:text-base text-coffee-brown leading-relaxed">
              Whether it&apos;s a weekend running club in Pune, a Tamil readers
              group in Bengaluru, or a study circle for your college batch,
              every Raahi member can switch to Creator Mode and launch up to
              4 communities for free.
            </p>
            <div className="pt-2">
              <Link to="/register">
                <Button variant="primary" className="px-6 py-3 text-base">
                  <PlusCircle className="h-4 w-4" />
                  Create your first community
                </Button>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6 grid gap-4 sm:grid-cols-2">
            <Card className="space-y-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-terracotta/15 text-terracotta">
                <MapPin className="h-4 w-4" />
              </div>
              <h3 className="font-display text-lg font-semibold text-deep-jamun">
                City &amp; Language Rules
              </h3>
              <p className="text-xs text-coffee-brown leading-relaxed">
                Set your city, preferred languages, privacy level, and optional
                gender eligibility so the right people find you.
              </p>
            </Card>

            <Card className="space-y-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sage-olive/20 text-deep-jamun">
                <ImageIcon className="h-4 w-4" />
              </div>
              <h3 className="font-display text-lg font-semibold text-deep-jamun">
                Custom Cover &amp; Group Chat
              </h3>
              <p className="text-xs text-coffee-brown leading-relaxed">
                Upload a community cover banner, post updates, and host an
                active group chat with built-in member moderation.
              </p>
            </Card>

            <Card className="space-y-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted-haldi/35 text-deep-jamun">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <h3 className="font-display text-lg font-semibold text-deep-jamun">
                Moderation Controls
              </h3>
              <p className="text-xs text-coffee-brown leading-relaxed">
                Approve join requests, review member reports, and keep
                discussions respectful with clear circle guidelines.
              </p>
            </Card>

            <Card className="space-y-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-deep-jamun/10 text-deep-jamun">
                <BarChart3 className="h-4 w-4" />
              </div>
              <h3 className="font-display text-lg font-semibold text-deep-jamun">
                Growth Analytics
              </h3>
              <p className="text-xs text-coffee-brown leading-relaxed">
                Track member growth, active posts, and engagement from your
                Creator dashboard—and scale anytime with Creator Passes.
              </p>
            </Card>
          </div>
        </div>
      </section>

      {/* SAFETY & ABOUT */}
      <section id="safety" className="bg-deep-jamun text-old-paper py-16">
        <div id="about" className="mx-auto max-w-6xl px-4 sm:px-6 grid gap-10 md:grid-cols-2 items-center">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-md bg-muted-haldi/20 px-3 py-1 text-xs font-medium text-muted-haldi">
              <ShieldCheck className="h-4 w-4" />
              Accountability &amp; Member Safety
            </div>
            <h2 className="font-display text-3xl font-semibold text-old-paper">
              Communities thrive when boundaries are respected.
            </h2>
            <p className="text-sm sm:text-base text-sandstone leading-relaxed">
              Every community has clear rules, optional gender-specific eligibility
              (Male-only, Female-only, Non-binary-only, or Unisex), consent-based help
              requests before private messaging, and independent platform-level safety
              reporting.
            </p>
          </div>

          <div className="rounded-xl border border-sandstone/25 bg-surface/5 p-6 space-y-4">
            <div className="flex items-start gap-3">
              <BookOpen className="h-5 w-5 text-muted-haldi shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-old-paper">Not a dating platform</p>
                <p className="text-xs text-sandstone mt-1">
                  Raahi is built strictly for peer connection, local knowledge sharing,
                  friendship, and mutual support in a new city.
                </p>
              </div>
            </div>
            <div className="pt-2">
              <Link to="/register">
                <Button variant="primary">Create your free Raahi account</Button>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}