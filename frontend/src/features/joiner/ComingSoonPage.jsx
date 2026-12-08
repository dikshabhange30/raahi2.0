import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';

export default function ComingSoonPage({ title, phase, description }) {
  return (
    <Card className="space-y-3 py-10 text-center max-w-lg mx-auto">
      <Badge tone="haldi">{phase}</Badge>
      <h1 className="font-display text-2xl font-semibold text-deep-jamun">
        {title}
      </h1>
      <p className="text-sm text-coffee-brown leading-relaxed">{description}</p>
    </Card>
  );
}
