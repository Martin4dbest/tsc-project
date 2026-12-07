import { Suspense } from "react";

type Props = {
  searchParams: Promise<{
    reference?: string;
    flow?: string;
  }>;
};

async function MobilePaymentCallbackContent({ searchParams }: Props) {
  const params = await searchParams;
  const reference = params.reference?.trim() || "";
  const isIntraCity = params.flow === "intra_city";

  const deepLink =
    isIntraCity && reference
      ? `tsc://intra-city-payment?reference=${encodeURIComponent(reference)}`
      : reference
        ? `tsc://wallet-payment?reference=${encodeURIComponent(reference)}`
        : null;

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      {deepLink ? (
        <>
          <meta httpEquiv="refresh" content={`1;url=${deepLink}`} />
          <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-2xl text-emerald-600">
              ✓
            </div>
            <h1 className="mt-5 text-2xl font-bold text-slate-900">
              Payment received
            </h1>
            <p className="mt-3 text-slate-600">
              Return to the TSC app to verify your payment.
            </p>
            <a
              href={deepLink}
              className="mt-6 inline-flex rounded-xl bg-[#071D49] px-6 py-3 font-semibold text-white"
            >
              Return to TSC app
            </a>
          </div>
        </>
      ) : (
        <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-sm">
          <h1 className="text-2xl font-bold text-slate-900">
            Payment received
          </h1>
          <p className="mt-3 text-slate-600">
            Your payment has been received. Return to TSC while we confirm your transaction.
          </p>
        </div>
      )}
    </main>
  );
}

function CallbackFallback() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <p className="text-slate-600">Confirming your payment...</p>
    </main>
  );
}

export default function MobilePaymentCallbackPage(props: Props) {
  return (
    <Suspense fallback={<CallbackFallback />}>
      <MobilePaymentCallbackContent searchParams={props.searchParams} />
    </Suspense>
  );
}
