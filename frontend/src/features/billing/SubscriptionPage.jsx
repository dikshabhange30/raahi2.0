import { useEffect, useState, useCallback } from 'react';
import {
  CreditCard,
  Sparkles,
  CheckCircle2,
  XCircle,
  Receipt,
  ShieldCheck,
  Clock,
  RefreshCw,
  X,
} from 'lucide-react';
import apiClient from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';

function formatPrice(pricePaise, currency = 'INR') {
  if (pricePaise === null || pricePaise === undefined) {
    return 'Pricing TBD';
  }
  const amount = (pricePaise / 100).toFixed(pricePaise % 100 === 0 ? 0 : 2);
  return currency === 'INR' ? `₹${amount}` : `${currency} ${amount}`;
}

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.querySelector(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(true));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function SubscriptionPage() {
  const { refreshUser } = useAuth();
  const [plans, setPlans] = useState([]);
  const [billing, setBilling] = useState(null);
  const [capacity, setCapacity] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyPlanId, setBusyPlanId] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  // Mock Payment Gateway Checkout Modal state
  const [activeOrder, setActiveOrder] = useState(null);
  const [simulating, setSimulating] = useState(false);

  const loadBillingData = useCallback(async () => {
    setLoading(true);
    try {
      const [plansRes, billingRes, capRes] = await Promise.all([
        apiClient.get('/plans'),
        apiClient.get('/billing/me'),
        apiClient.get('/communities/my/capacity'),
      ]);
      setPlans(plansRes.data);
      setBilling(billingRes.data);
      setCapacity(capRes.data);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Could not load billing information.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBillingData();
  }, [loadBillingData]);

  const openRazorpayCheckout = async (orderData) => {
    const loaded = await loadRazorpayScript();
    if (!loaded || !window.Razorpay) {
      setFeedback({
        type: 'error',
        text: 'Could not load Razorpay Checkout SDK. Please check your internet connection.',
      });
      return;
    }

    const payload = orderData.checkout_payload || {};
    const options = {
      key: payload.key_id,
      name: 'Raahi',
      description: orderData.plan_name,
      prefill: payload.prefill || {},
      theme: { color: '#B96D50' },
      handler: async (response) => {
        setFeedback({
          type: 'success',
          text: 'Verifying your Razorpay payment signature...',
        });
        try {
          await apiClient.post('/billing/razorpay/verify', {
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
            razorpay_order_id: response.razorpay_order_id || null,
            razorpay_subscription_id: response.razorpay_subscription_id || null,
          });
          setFeedback({
            type: 'success',
            text: 'Payment verified! Your subscription is active and your extra community slots are unlocked.',
          });
          await Promise.all([loadBillingData(), refreshUser()]);
        } catch (err) {
          setFeedback({
            type: 'error',
            text:
              err.response?.data?.detail ||
              'Payment completed, but verification failed. Please refresh or contact support.',
          });
        }
      },
      modal: {
        ondismiss: () => {
          setFeedback({
            type: 'error',
            text: 'Checkout window closed before payment completion.',
          });
        },
      },
    };

    if (orderData.checkout_mode === 'subscription' && orderData.provider_subscription_id) {
      options.subscription_id = orderData.provider_subscription_id;
    } else {
      options.order_id = orderData.provider_order_id;
      options.amount = orderData.amount_paise;
      options.currency = orderData.currency || 'INR';
    }

    const rzp = new window.Razorpay(options);
    rzp.on('payment.failed', (resp) => {
      setFeedback({
        type: 'error',
        text:
          resp?.error?.description ||
          'Razorpay reported a payment failure. Please try again.',
      });
    });
    rzp.open();
  };

  const handleStartCheckout = async (planId) => {
    setBusyPlanId(planId);
    setFeedback({ type: '', text: '' });
    try {
      const res = await apiClient.post('/billing/checkout', { plan_id: planId });
      if (res.data.provider === 'razorpay') {
        await openRazorpayCheckout(res.data);
      } else {
        setActiveOrder(res.data);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Unable to start checkout.',
      });
    } finally {
      setBusyPlanId(null);
    }
  };

  const handleSimulateGatewayOutcome = async (outcome) => {
    if (!activeOrder) return;
    setSimulating(true);
    setFeedback({ type: '', text: '' });
    try {
      await apiClient.post('/billing/dev/simulate-webhook', {
        provider_order_id: activeOrder.provider_order_id,
        outcome,
        failure_reason:
          outcome === 'failed'
            ? 'Simulated card/UPI decline in sandbox mode.'
            : null,
      });
      setActiveOrder(null);
      setFeedback({
        type: outcome === 'captured' ? 'success' : 'error',
        text:
          outcome === 'captured'
            ? 'Signed webhook verified! Your subscription is active and capacity has been updated.'
            : 'Payment failed event recorded. No slots were added.',
      });
      await Promise.all([loadBillingData(), refreshUser()]);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Webhook simulation failed.',
      });
    } finally {
      setSimulating(false);
    }
  };

  const handleCancelSubscription = async (subId, immediateDevExpiry = false) => {
    const confirmText = immediateDevExpiry
      ? 'Simulate immediate subscription expiry? Your existing communities and memberships will be preserved, and slots will revert to free limits.'
      : 'Cancel auto-renewal at the end of the current billing period?';

    if (!window.confirm(confirmText)) return;

    setFeedback({ type: '', text: '' });
    try {
      await apiClient.post(
        `/billing/subscriptions/${subId}/cancel?immediate_dev_expiry=${immediateDevExpiry}`
      );
      setFeedback({
        type: 'success',
        text: immediateDevExpiry
          ? 'Subscription expired. Existing circles were preserved and capacity reverted to free limits.'
          : 'Auto-renewal cancelled. Your pass remains active until the end of the current billing period.',
      });
      await Promise.all([loadBillingData(), refreshUser()]);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.detail || 'Could not update subscription.',
      });
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-36 rounded-xl border border-sandstone bg-surface/60 animate-pulse" />
        <div className="h-64 rounded-xl border border-sandstone bg-surface/60 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
          Capacity &amp; Membership Passes
        </p>
        <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
          Subscriptions &amp; Community Slots
        </h1>
        <p className="text-sm text-coffee-brown mt-1">
          Expand your community creation slots or joining slots independently. If a
          pass expires or is refunded, your existing communities and memberships stay safe.
        </p>
      </div>

      {feedback.text && (
        <div
          className={`rounded-xl border p-3.5 text-sm ${
            feedback.type === 'error'
              ? 'border-terracotta bg-terracotta/10 text-terracotta-dark'
              : 'border-sage-olive/50 bg-sage-olive/15 text-deep-jamun'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Current Entitlements Breakdown */}
      {billing && capacity && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-coffee-brown">
                Community Creation Allowance
              </span>
              <Badge tone="haldi">
                {billing.base_created_slots} Free + {billing.bonus_created_slots} Add-on
              </Badge>
            </div>
            <p className="font-display text-3xl font-semibold text-deep-jamun">
              {capacity.created_count}{' '}
              <span className="text-base font-normal text-coffee-brown">
                / {billing.max_created_communities} created
              </span>
            </p>
            <p className="text-xs text-coffee-brown">
              {billing.can_create_communities
                ? 'Creator privileges active.'
                : 'Creator privileges currently restricted by Platform Safety.'}
            </p>
          </Card>

          <Card className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-coffee-brown">
                Community Joining Allowance
              </span>
              <Badge tone="sage">
                {billing.base_joined_slots} Free + {billing.bonus_joined_slots} Add-on
              </Badge>
            </div>
            <p className="font-display text-3xl font-semibold text-deep-jamun">
              {capacity.joined_count}{' '}
              <span className="text-base font-normal text-coffee-brown">
                / {billing.max_joined_communities} joined
              </span>
            </p>
            <p className="text-xs text-coffee-brown">
              Owned communities never consume your joining slots.
            </p>
          </Card>
        </div>
      )}

      {/* Available Add-on Plans */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-semibold text-deep-jamun">
            Available Capacity Passes
          </h2>
          <Badge tone="sandstone">INR Billing</Badge>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {plans.map((plan) => (
            <Card
              key={plan.id}
              className="flex flex-col justify-between space-y-5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <Badge
                    tone={
                      plan.entitlement_type === 'creator_slots'
                        ? 'terracotta'
                        : plan.entitlement_type === 'joiner_slots'
                        ? 'sage'
                        : 'haldi'
                    }
                    className="capitalize"
                  >
                    {plan.entitlement_type.replace('_', ' ')}
                  </Badge>
                  <span className="text-xs text-coffee-brown capitalize">
                    {plan.billing_interval}
                  </span>
                </div>

                <h3 className="font-display text-xl font-semibold text-deep-jamun">
                  {plan.name}
                </h3>

                <p className="font-display text-2xl font-semibold text-terracotta">
                  {formatPrice(plan.price_paise, plan.currency)}
                  {plan.price_paise !== null && (
                    <span className="text-xs font-sans font-normal text-coffee-brown">
                      {' '}
                      / {plan.billing_interval === 'yearly' ? 'year' : 'month'}
                    </span>
                  )}
                </p>

                <p className="text-xs text-coffee-brown leading-relaxed">
                  {plan.description}
                </p>

                <div className="space-y-1.5 border-t border-sandstone pt-3 text-xs text-deep-jamun">
                  {plan.extra_creator_slots > 0 && (
                    <p className="flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-terracotta" />+
                      {plan.extra_creator_slots} extra community creation slots
                    </p>
                  )}
                  {plan.extra_joiner_slots > 0 && (
                    <p className="flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-sage-olive" />+
                      {plan.extra_joiner_slots} extra community joining slots
                    </p>
                  )}
                  {plan.razorpay_plan_id && (
                    <p className="flex items-center gap-1.5 text-sage-olive font-medium">
                      <RefreshCw className="h-3.5 w-3.5" />
                      Auto-renewing subscription
                    </p>
                  )}
                </div>
              </div>

              <Button
                variant="primary"
                className="w-full py-2.5 text-xs"
                disabled={busyPlanId === plan.id}
                onClick={() => handleStartCheckout(plan.id)}
              >
                <CreditCard className="h-3.5 w-3.5" />
                {busyPlanId === plan.id ? 'Starting Checkout...' : 'Select Pass'}
              </Button>
            </Card>
          ))}
        </div>
      </div>

      {/* My Subscriptions */}
      {billing && billing.subscriptions.length > 0 && (
        <Card className="space-y-4">
          <h2 className="font-display text-xl font-semibold text-deep-jamun border-b border-sandstone pb-3">
            Your Subscriptions
          </h2>
          <div className="space-y-3">
            {billing.subscriptions.map((sub) => (
              <div
                key={sub.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-lg border border-sandstone bg-old-paper/60 p-4 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm text-deep-jamun">
                      {sub.plan_name}
                    </span>
                    <Badge
                      tone={
                        sub.status === 'active'
                          ? 'sage'
                          : sub.status === 'expired' || sub.status === 'cancelled'
                          ? 'sandstone'
                          : 'haldi'
                      }
                      className="capitalize"
                    >
                      {sub.status}
                    </Badge>
                    {sub.provider_subscription_id && sub.status === 'active' && !sub.cancel_at_period_end && (
                      <Badge tone="sage">Auto-renews</Badge>
                    )}
                    {sub.cancel_at_period_end && sub.status === 'active' && (
                      <Badge tone="terracotta">Cancels at period end</Badge>
                    )}
                  </div>
                  {sub.current_period_end && (
                    <p className="text-coffee-brown flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" />
                      Valid until{' '}
                      {new Date(sub.current_period_end).toLocaleDateString(
                        'en-IN'
                      )}
                    </p>
                  )}
                </div>

                {sub.status === 'active' && (
                  <div className="flex flex-wrap items-center gap-2">
                    {!sub.cancel_at_period_end && (
                      <Button
                        variant="outline"
                        className="py-1.5 px-3 text-xs"
                        onClick={() => handleCancelSubscription(sub.id, false)}
                      >
                        Cancel Auto-Renewal
                      </Button>
                    )}
                    {sub.provider === 'mock' && (
                      <Button
                        variant="ghost"
                        className="py-1.5 px-3 text-xs text-terracotta-dark"
                        onClick={() => handleCancelSubscription(sub.id, true)}
                      >
                        Dev: Simulate Expiry
                      </Button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Invoices & Payment History */}
      {billing && (billing.invoices.length > 0 || billing.payments.length > 0) && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="space-y-4">
            <div className="flex items-center gap-2 border-b border-sandstone pb-3">
              <Receipt className="h-4 w-4 text-terracotta" />
              <h2 className="font-display text-lg font-semibold text-deep-jamun">
                Invoices
              </h2>
            </div>
            {billing.invoices.length === 0 ? (
              <p className="text-xs text-coffee-brown">No invoices issued yet.</p>
            ) : (
              <div className="space-y-2.5">
                {billing.invoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between rounded-lg border border-sandstone bg-old-paper/60 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-mono font-semibold text-deep-jamun">
                        {inv.invoice_number}
                      </p>
                      <p className="text-coffee-brown">
                        {inv.plan_name_snapshot}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-deep-jamun">
                        {formatPrice(inv.amount_paise, inv.currency)}
                      </p>
                      <Badge
                        tone={inv.status === 'refunded' ? 'terracotta' : 'sage'}
                        className="uppercase text-[10px]"
                      >
                        {inv.status}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="space-y-4">
            <div className="flex items-center gap-2 border-b border-sandstone pb-3">
              <CreditCard className="h-4 w-4 text-sage-olive" />
              <h2 className="font-display text-lg font-semibold text-deep-jamun">
                Payment History
              </h2>
            </div>
            {billing.payments.length === 0 ? (
              <p className="text-xs text-coffee-brown">No payment records yet.</p>
            ) : (
              <div className="space-y-2.5">
                {billing.payments.map((pay) => (
                  <div
                    key={pay.id}
                    className="flex items-center justify-between rounded-lg border border-sandstone bg-old-paper/60 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-deep-jamun">
                        {pay.plan_name || 'Plan Order'}
                      </p>
                      <p className="font-mono text-[11px] text-dusty-stone">
                        {pay.provider_payment_id || pay.provider_order_id}
                      </p>
                      {pay.failure_reason && (
                        <p className="text-terracotta-dark mt-0.5">
                          {pay.failure_reason}
                        </p>
                      )}
                    </div>
                    <Badge
                      tone={
                        pay.status === 'captured'
                          ? 'sage'
                          : pay.status === 'failed' || pay.status === 'refunded'
                          ? 'terracotta'
                          : 'haldi'
                      }
                      className="capitalize"
                    >
                      {pay.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Mock Payment Gateway Checkout Modal (Used when PAYMENT_PROVIDER=mock) */}
      {activeOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-deep-jamun/55 p-4">
          <Card className="w-full max-w-md space-y-5 border-terracotta shadow-xl">
            <div className="flex items-start justify-between border-b border-sandstone pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-terracotta" />
                <div>
                  <h3 className="font-display text-lg font-semibold text-deep-jamun">
                    Raahi Sandbox Checkout
                  </h3>
                  <p className="text-xs text-coffee-brown">
                    Provider: <strong className="uppercase">{activeOrder.provider}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveOrder(null)}
                className="text-coffee-brown hover:text-deep-jamun cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-lg border border-sandstone bg-old-paper/70 p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-coffee-brown">Selected Pass</span>
                <span className="font-semibold text-deep-jamun">
                  {activeOrder.plan_name}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-coffee-brown">Order Reference</span>
                <span className="font-mono text-deep-jamun">
                  {activeOrder.provider_order_id}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-coffee-brown">Amount</span>
                <span className="font-semibold text-terracotta">
                  {formatPrice(activeOrder.amount_paise, activeOrder.currency)}
                </span>
              </div>
            </div>

            <p className="text-xs text-coffee-brown leading-relaxed">
              Subscriptions never activate directly from frontend clicks. Choose an
              outcome below to send an HMAC-SHA256 signed webhook to the backend:
            </p>

            <div className="space-y-2.5">
              <Button
                variant="sage"
                className="w-full py-2.5 text-xs"
                disabled={simulating}
                onClick={() => handleSimulateGatewayOutcome('captured')}
              >
                <CheckCircle2 className="h-4 w-4" />
                {simulating
                  ? 'Verifying Webhook...'
                  : 'Simulate Successful Payment (Signed Webhook)'}
              </Button>
              <Button
                variant="outline"
                className="w-full py-2.5 text-xs border-terracotta text-terracotta-dark"
                disabled={simulating}
                onClick={() => handleSimulateGatewayOutcome('failed')}
              >
                <XCircle className="h-4 w-4" />
                Simulate Failed Payment
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}