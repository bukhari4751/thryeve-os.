import { AlertTriangle, ExternalLink, Landmark } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PublicShell } from "@/components/public-shell";

export const dynamic = "force-dynamic";

const OFFICIAL_SOURCES = [
  {
    group: "Tax, Licensing & Business Registrations",
    items: [
      { title: "GST Registration & Return Filing", dept: "Goods and Services Tax Network (GSTN)", url: "https://www.gst.gov.in/" },
      { title: "PAN Card, TAN & Income Tax Return (ITR)", dept: "Income Tax Department, Ministry of Finance", url: "https://www.incometax.gov.in/iec/foportal/" },
      { title: "Company, LLP, OPC & Shop Act Approvals", dept: "National Single Window System (DPIIT)", url: "https://www.nsws.gov.in/" },
      { title: "Udyam MSME Registration & MSME Schemes", dept: "Ministry of MSME, Government of India", url: "https://www.msme.gov.in/" },
      { title: "FSSAI Food Safety License (FoSCoS)", dept: "Food Safety and Standards Authority of India", url: "https://foscos.fssai.gov.in/" },
      { title: "Import Export Code (IEC)", dept: "Directorate General of Foreign Trade (DGFT)", url: "https://www.dgft.gov.in/" },
      { title: "Trademark & IP Filing", dept: "Office of CGPDTM (IP India)", url: "https://ipindia.gov.in/" },
      { title: "Digital Signature Certificate (DSC)", dept: "Controller of Certifying Authorities (MeitY)", url: "https://cca.gov.in/" },
      { title: "National Portal of India", dept: "Government of India", url: "https://www.india.gov.in/" },
    ],
  },
  {
    group: "Central & State MSME Schemes, Loans & Subsidies",
    items: [
      { title: "PMEGP Margin Money Subsidy", dept: "Ministry of MSME (KVIC / KVIB / DIC)", url: "https://pmegp.msme.gov.in/" },
      { title: "myScheme National Government Schemes Directory", dept: "National e-Governance Division (MeitY)", url: "https://www.myscheme.gov.in/" },
      { title: "J&K Mission Youth (Tejaswini & Youth Entrepreneurship)", dept: "myScheme Official Portal / Government of J&K", url: "https://www.myscheme.gov.in/schemes/tejaswini" },
      { title: "JanSamarth National Credit-Linked Schemes", dept: "Ministry of Finance, Government of India", url: "https://www.jansamarth.in/" },
      { title: "Pradhan Mantri Mudra Yojana (PMMY)", dept: "MUDRA / Ministry of Finance", url: "https://www.mudra.org.in/" },
      { title: "CGTMSE Collateral-Free Credit Guarantee", dept: "Ministry of MSME & SIDBI Trust", url: "https://www.cgtmse.in/" },
      { title: "Stand-Up India (Women & SC/ST Entrepreneurs)", dept: "Department of Financial Services / SIDBI", url: "https://www.standupmitra.in/" },
      { title: "PM Vishwakarma Yojana (Artisans & Craftspeople)", dept: "Ministry of MSME", url: "https://pmvishwakarma.gov.in/" },
      { title: "PMFME Micro Food Processing Subsidy", dept: "Ministry of Food Processing Industries (MoFPI)", url: "https://pmfme.mofpi.gov.in/" },
      { title: "Startup India DPIIT Recognition & Seed Fund", dept: "DPIIT, Ministry of Commerce & Industry", url: "https://www.startupindia.gov.in/" },
      { title: "PM SVANidhi Urban Vendor Working Capital", dept: "Ministry of Housing & Urban Affairs (MoHUA)", url: "https://pmsvanidhi.mohua.gov.in/" },
      { title: "MSME Sustainable (ZED) Certification", dept: "Ministry of MSME", url: "https://zed.msme.gov.in/" },
      { title: "National SC-ST Hub & MSME Procurement", dept: "Ministry of MSME / NSIC", url: "https://www.scsthub.in/" },
    ],
  },
];

export default async function OfficialSourcesPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();

  return (
    <PublicShell isSignedIn={Boolean(auth.user)}>
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-amber/40 bg-amber/8 p-5 sm:p-7">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 size-6 shrink-0 text-amber" />
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-amber">Mandatory Transparency Disclosure</p>
              <h1 className="font-display text-2xl font-extrabold text-fg sm:text-3xl">
                Official Government Information Sources &amp; Disclaimer
              </h1>
              <p className="text-sm leading-relaxed text-muted">
                <strong className="text-fg">Thryeve OS does NOT represent a government entity.</strong> Thryeve OS is owned and operated by{" "}
                <strong className="text-fg">Thryeve Pvt. Ltd.</strong>, a privately registered company in India, and is{" "}
                <strong className="text-fg">not affiliated with, endorsed by, or authorized by</strong> the Government of India or any State/UT Government.
                All government scheme, subsidy, licensing, and registration reference details are sourced from the official public government portals listed below. Users may click any URL below to verify official circulars and apply directly for free, or opt for private assisted filing via Thryeve Pvt. Ltd.&apos;s WhatsApp customer support desk with explicit consent.
              </p>
            </div>
          </div>
        </div>

        {OFFICIAL_SOURCES.map((sec) => (
          <section key={sec.group} className="space-y-3">
            <h2 className="font-display text-lg font-bold text-fg sm:text-xl">{sec.group}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {sec.items.map((item) => (
                <a
                  key={item.title}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="card flex items-start gap-3 p-4 transition hover:border-blue"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-blue/10 text-blue">
                    <Landmark className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-sm font-bold text-fg">{item.title}</p>
                    <p className="mt-0.5 text-xs text-muted">{item.dept}</p>
                    <p className="mt-1.5 inline-flex items-center gap-1 break-all text-xs font-semibold text-blue underline">
                      {item.url} <ExternalLink className="size-3 shrink-0" />
                    </p>
                  </div>
                </a>
              ))}
            </div>
          </section>
        ))}
      </div>
    </PublicShell>
  );
}
