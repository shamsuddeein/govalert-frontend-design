import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  PlusCircle,
  ArrowLeft,
  Building2,
  Calendar,
  Globe,
  Briefcase,
  FileText,
  ShieldCheck,
  Send,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Eye,
  Megaphone,
} from "lucide-react";
import { toast } from "sonner";
import { adminApi, getAdminUser, AdminAgency, AdminPortal } from "../lib/adminApi";
import { cn } from "../lib/utils";
import { ImageUpload, composeJobDescription } from "../components/admin/ImageUpload";
import { agencyLogoIsInitialsFallback } from "../lib/logoFallback";
import { FormSteps, FormStepFooter } from "../components/FormSteps";

export const Route = createFileRoute("/admin/jobs-create")({
  component: AdminJobsCreate,
});

const EVENT_TYPES = [
  {
    id: "RECRUITMENT_OPEN",
    label: "Recruitment Open",
    description: "New job openings or portal registration open",
    badgeBg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
  },
  {
    id: "DEADLINE_EXTENDED",
    label: "Deadline Extended",
    description: "Application closing date has been pushed back",
    badgeBg: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30",
  },
  {
    id: "SHORTLIST_PUBLISHED",
    label: "Shortlist Published",
    description: "Screening list or successful candidate names released",
    badgeBg: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30",
  },
  {
    id: "RECRUITMENT_CLOSED",
    label: "Recruitment Closed",
    description: "Application window has officially ended",
    badgeBg: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30",
  },
  {
    id: "BROADCAST",
    label: "Official Broadcast",
    description: "Official agency update or high-priority announcement",
    badgeBg: "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/30",
  },
  {
    id: "OTHER",
    label: "General Update",
    description: "Other recruitment news or portal information",
    badgeBg: "bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border-zinc-500/30",
  },
];

const NIGERIAN_STATES = [
  "Federal",
  "Nationwide",
  "Abia",
  "Adamawa",
  "Akwa Ibom",
  "Anambra",
  "Bauchi",
  "Bayelsa",
  "Benue",
  "Borno",
  "Cross River",
  "Delta",
  "Ebonyi",
  "Edo",
  "Ekiti",
  "Enugu",
  "Federal Capital Territory",
  "Gombe",
  "Imo",
  "Jigawa",
  "Kaduna",
  "Kano",
  "Katsina",
  "Kebbi",
  "Kogi",
  "Kwara",
  "Lagos",
  "Nasarawa",
  "Niger",
  "Ogun",
  "Ondo",
  "Osun",
  "Oyo",
  "Plateau",
  "Rivers",
  "Sokoto",
  "Taraba",
  "Yobe",
  "Zamfara",
] as const;

function AdminJobsCreate() {
  const navigate = useNavigate();
  const currentStaff = getAdminUser();
  const perms = new Set(currentStaff?.permissions || []);
  const isSuper = currentStaff?.role === "super_admin";
  const canCreateAlerts = isSuper || perms.has("alerts:create");
  const canPublishAlerts = isSuper || perms.has("alerts:publish");
  const [agencies, setAgencies] = useState<AdminAgency[]>([]);
  const [portals, setPortals] = useState<AdminPortal[]>([]);
  const [loadingPortals, setLoadingPortals] = useState(false);
  const [loadingAgencies, setLoadingAgencies] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [step, setStep] = useState(0);
  const [stepError, setStepError] = useState("");
  const JOB_STEPS = [
    { id: "agency", label: "Agency" },
    { id: "details", label: "Job details" },
    { id: "publishing", label: "Publishing" },
    { id: "review", label: "Review" },
  ];

  // Form State
  const [isCustomAgency, setIsCustomAgency] = useState<boolean>(false);
  const [customAgencyName, setCustomAgencyName] = useState<string>("");
  const [customAgencyAcronym, setCustomAgencyAcronym] = useState<string>("");
  const [customCategory, setCustomCategory] = useState<string>("Civil Service");

  const [selectedAgencyId, setSelectedAgencyId] = useState<number | "">("");
  const [selectedPortalId, setSelectedPortalId] = useState<number | "">("");
  const [eventType, setEventType] = useState<string>("RECRUITMENT_OPEN");
  const [title, setTitle] = useState<string>("");
  const [positions, setPositions] = useState<string>("");
  const [deadline, setDeadline] = useState<string>("");
  const [requirements, setRequirements] = useState<string>("");
  const [sourceUrl, setSourceUrl] = useState<string>("");
  const [contentExcerpt, setContentExcerpt] = useState<string>("");
  const [trustScore, setTrustScore] = useState<number>(0); // never default to 100, score is earned by evidence
  const [status, setStatus] = useState<"APPROVED" | "PENDING" | "HELD">("PENDING");
  const [notifySubscribers, setNotifySubscribers] = useState<boolean>(true);
  // Structured content fields (Admin System): one field per section,
  // composed into the clean structured description on publish.
  const [intro, setIntro] = useState<string>("");
  const [positionsSummary, setPositionsSummary] = useState<string>("");
  const [whoCanApply, setWhoCanApply] = useState<string>("");
  const [howToApply, setHowToApply] = useState<string>("");
  const [whatToSubmit, setWhatToSubmit] = useState<string>("");
  const [deadlineNote, setDeadlineNote] = useState<string>("");
  const [important, setImportant] = useState<string>("Government recruitment is free. Never pay anyone for this application.");
  const [closingDate, setClosingDate] = useState<string>("");
  const [advertDate, setAdvertDate] = useState<string>("");
  const [applyUrl, setApplyUrl] = useState<string>("");
  const [locationState, setLocationState] = useState<string>("");
  const [location, setLocation] = useState<string>("");
  const [evidenceNotes, setEvidenceNotes] = useState<string>("");
  const [submitForReview, setSubmitForReview] = useState<boolean>(false);
  const [coverDataUrl, setCoverDataUrl] = useState<string | null>(null);
  const composedDescription = composeJobDescription({
    intro, positions, whoCanApply, howToApply, whatToSubmit, deadlineNote, important,
  });
  const hasEmDashInCopy = [title, intro, composedDescription, positions, positionsSummary, requirements, deadline]
    .some((v) => v.includes("\u2014"));

  // Load Agencies
  useEffect(() => {
    const fetchAgencies = async () => {
      setLoadingAgencies(true);
      try {
        const data = await adminApi.getAgencies();
        setAgencies(data);
        // No auto-select: final review must reflect a real choice.
      } catch (err: any) {
        toast.error("Failed to load agency list.");
      } finally {
        setLoadingAgencies(false);
      }
    };

    fetchAgencies();
  }, []);

  // Load Portals when agency changes
  useEffect(() => {
    if (!selectedAgencyId || isCustomAgency) {
      setPortals([]);
      setSelectedPortalId("");
      return;
    }

    const fetchPortals = async () => {
      setLoadingPortals(true);
      try {
        const data = await adminApi.getPortals({ agency: String(selectedAgencyId) });
        const agencyIdNum = Number(selectedAgencyId);
        const filtered = data.filter((p) => !p.agency || Number(p.agency) === agencyIdNum);
        setPortals(filtered);
        if (filtered.length > 0) {
          setSelectedPortalId(filtered[0].id);
          // Never auto-fill the source URL with the portal homepage:
          // the editor must paste the exact announcement page.
        } else {
          setSelectedPortalId("");
        }
      } catch (err) {
        setPortals([]);
      } finally {
        setLoadingPortals(false);
      }
    };

    fetchPortals();
  }, [selectedAgencyId, isCustomAgency]);

  const selectedAgency = agencies.find((a) => a.id === Number(selectedAgencyId));

  const validateStep = (target: number): string => {
    if (target === 0) {
      if (!isCustomAgency && !selectedAgencyId) return "Please select an agency or switch to Custom / External Agency.";
      if (isCustomAgency && !customAgencyName.trim()) return "Please enter the Custom Agency Name.";
    }
    if (target === 1) {
      if (!title.trim()) return "Job title / headline is required.";
      if (!sourceUrl.trim()) return "Official source URL is required, link the exact announcement page.";
      try {
        const u = new URL(sourceUrl.trim());
        if ((u.pathname === "/" || u.pathname === "") && !u.search) return "That is an agency homepage, not the exact announcement page.";
      } catch { return "Official source URL is not a valid URL."; }
      if (applyUrl.trim()) {
        try { new URL(applyUrl.trim()); } catch { return "Apply URL is not a valid URL."; }
      }
    }
    if (target === 2 && status === "APPROVED") {
      const missing: string[] = [];
      if (!closingDate && !deadline.trim()) missing.push("closing date/deadline");
      if (!advertDate) missing.push("advert published date");
      if (!intro.trim() && !composedDescription.trim()) missing.push("intro/description");
      if (!whoCanApply.trim()) missing.push("who can apply");
      if (!howToApply.trim()) missing.push("how to apply");
      if (missing.length) return `Cannot publish, missing: ${missing.join(", ")}. Go back and complete them, or save as PENDING draft.`;
    }
    return "";
  };

  const goNext = () => {
    const error = validateStep(step);
    if (error) {
      setStepError(error);
      toast.error(error);
      return;
    }
    setStepError("");
    setStep((value) => Math.min(3, value + 1));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 3) {
      goNext();
      return;
    }
    const firstError = [0, 1, 2].map((target) => ({ target, error: validateStep(target) })).find((item) => item.error);
    if (firstError) {
      setStep(firstError.target);
      setStepError(firstError.error);
      toast.error(firstError.error);
      return;
    }

    if (!canCreateAlerts) {
      toast.error("Your role does not have permission to create job alerts.");
      return;
    }
    const effectiveStatus = canPublishAlerts || status !== "APPROVED" ? status : "PENDING";
    if (!isCustomAgency && !selectedAgencyId) {
      toast.error("Please select an agency or switch to Custom / External Agency.");
      return;
    }

    if (isCustomAgency && !customAgencyName.trim()) {
      toast.error("Please enter the Custom Agency Name.");
      return;
    }

    if (!title.trim()) {
      toast.error("Job title / headline is required.");
      return;
    }

    if (!sourceUrl.trim()) {
      toast.error("Official source URL is required, link the exact announcement page.");
      return;
    }
    try {
      const u = new URL(sourceUrl.trim());
      if ((u.pathname === "/" || u.pathname === "") && !u.search) {
        toast.error("That is an agency homepage, not the exact announcement page.");
        return;
      }
    } catch { toast.error("Official source URL is not a valid URL."); return; }
    if (effectiveStatus === "APPROVED") {
      const missing: string[] = [];
      if (!closingDate && !deadline.trim()) missing.push("closing date/deadline");
      if (!advertDate) missing.push("advert published date");
      if (!intro.trim() && !composedDescription.trim()) missing.push("intro/description");
      if (!whoCanApply.trim()) missing.push("who can apply");
      if (!howToApply.trim()) missing.push("how to apply");
      if (missing.length) {
        toast.error(`Cannot publish, missing: ${missing.join(", ")}. Save as PENDING draft instead.`);
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await adminApi.createAlert({
        agency_id: !isCustomAgency && selectedAgencyId ? Number(selectedAgencyId) : undefined,
        custom_agency_name: isCustomAgency ? customAgencyName.trim() : undefined,
        custom_agency_acronym: isCustomAgency ? customAgencyAcronym.trim() : undefined,
        custom_category: isCustomAgency ? customCategory : undefined,
        portal_id: !isCustomAgency && selectedPortalId ? Number(selectedPortalId) : null,
        title: title.trim(),
        event_type: eventType,
        positions: positions.trim(),
        deadline: deadline.trim(),
        requirements: requirements.trim(),
        description: composedDescription,
        intro: intro.trim(),
        positions_summary: positionsSummary.trim(),
        closing_date: closingDate || null,
        original_published_date: advertDate || null,
        apply_url: applyUrl.trim(),
        location_state: locationState.trim(),
        location: location.trim(),
        cover_data_url: coverDataUrl || undefined,
        source_url: sourceUrl.trim(),
        content_excerpt: contentExcerpt.trim() || intro.trim(),
        trust_score: trustScore,
        status: effectiveStatus,
        workflow_status: effectiveStatus === "PENDING" && submitForReview ? "in_review" : undefined,
        evidence_notes: evidenceNotes.trim() || undefined,
        notify_subscribers: notifySubscribers && effectiveStatus === "APPROVED",
      });

      toast.success(res.detail || "Job post created & broadcasted successfully!");
      navigate({ to: "/admin/alerts" });
    } catch (err: any) {
      toast.error(err?.message || "Failed to create job post.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans antialiased pb-12">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4 sm:pb-5">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <Link
            to="/admin/alerts"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center p-2 rounded-[8px] bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground transition-colors shrink-0"
            title="Back to Alert Queue"
            aria-label="Back to Alert Queue"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold font-sans tracking-tight text-foreground flex items-center gap-2">
              <PlusCircle className="h-5 w-5 sm:h-6 sm:w-6 text-[#0a5c38] dark:text-[#3fb68e] shrink-0" />
              <span className="truncate">Post New Job / Alert</span>
            </h1>
            <p className="text-xs text-muted-foreground mt-1 font-sans">
              Manually post any recruitment opening, deadline extension, shortlist, or official notice.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
          <Link
            to="/admin/alerts"
            className="inline-flex min-h-[44px] sm:min-h-[36px] items-center px-4 py-2 bg-muted text-foreground font-semibold rounded-[8px] text-xs hover:bg-muted/80 transition-all cursor-pointer"
          >
            Cancel
          </Link>
        </div>
      </div>

      {/* Main Grid: Form (Left) & Preview (Right at xl >= 1280px so 1024px laptops stay roomy) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 xl:gap-8 items-start">
        {/* Form Column */}
        <form onSubmit={handleSubmit} noValidate className="xl:col-span-7 min-w-0 space-y-6">
          <FormSteps steps={JOB_STEPS} currentStep={step} onStepChange={(next) => { setStep(next); setStepError(""); }} />
          {stepError && (
            <div role="alert" tabIndex={-1} className="rounded-[10px] border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              {stepError}
            </div>
          )}
          {/* Section 1: Agency & Target */}
          <details open className={`bg-card border border-border rounded-[10px] p-4 sm:p-5 shadow-sm [&>*:not(summary)]:mt-4 ${step === 0 ? "" : "hidden"}`}>
            <summary className="flex items-center justify-between border-b border-border pb-3 cursor-pointer list-none min-h-[44px]">
              <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                <Building2 className="h-4 w-4 text-[#0a5c38] dark:text-[#3fb68e]" />
                <span>1. Agency &amp; Destination</span>
              </div>
            </summary>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setIsCustomAgency((prev) => !prev)}
                className="inline-flex min-h-[44px] sm:min-h-[32px] items-center text-xs font-semibold text-[#0a5c38] dark:text-[#3fb68e] hover:underline cursor-pointer"
              >
                {isCustomAgency ? "← Select Tracked Agency" : "+ Custom / External Agency"}
              </button>
            </div>

            {isCustomAgency ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-xs font-semibold text-foreground">
                    Agency Name <span className="text-destructive">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. National Intelligence Agency"
                    value={customAgencyName}
                    onChange={(e) => setCustomAgencyName(e.target.value)}
                    className="w-full h-[44px] px-3 rounded-[6px] bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[#0a5c38]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Acronym</label>
                  <input
                    type="text"
                    placeholder="e.g. NIA"
                    value={customAgencyAcronym}
                    onChange={(e) => setCustomAgencyAcronym(e.target.value)}
                    className="w-full h-[44px] px-3 rounded-[6px] bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[#0a5c38]"
                  />
                </div>
                <div className="space-y-1.5 md:col-span-3">
                  <label className="text-xs font-semibold text-foreground">Sector Category</label>
                  <select
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    className="w-full h-[44px] px-3 rounded-[6px] bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[#0a5c38]"
                  >
                    <option value="Security and Law Enforcement">Security and Law Enforcement</option>
                    <option value="Finance and Revenue">Finance and Revenue</option>
                    <option value="Education">Education</option>
                    <option value="Health">Health</option>
                    <option value="Transport and Infrastructure">Transport and Infrastructure</option>
                    <option value="Technology & Telecoms">Technology &amp; Telecoms</option>
                    <option value="Environment & Agriculture">Environment &amp; Agriculture</option>
                    <option value="Judiciary & Legal">Judiciary &amp; Legal</option>
                    <option value="Civil Service">Civil Service</option>
                    <option value="Energy and Resources">Energy and Resources</option>
                    <option value="Private Sector">Private Sector</option>
                    <option value="International & Development">International &amp; Development</option>
                  </select>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Agency Dropdown */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                    Target Agency <span className="text-destructive">*</span>
                  </label>
                  {loadingAgencies ? (
                    <div
                      role="status"
                      aria-live="polite"
                      className="h-[44px] w-full bg-muted animate-pulse rounded-[6px] flex items-center px-3 text-sm text-muted-foreground"
                    >
                      Loading agencies…
                    </div>
                  ) : (
                    <select
                      value={selectedAgencyId}
                      onChange={(e) => setSelectedAgencyId(e.target.value ? Number(e.target.value) : "")}
                      className="w-full h-[44px] px-3 rounded-[6px] bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[#0a5c38] font-sans cursor-pointer"
                      required={!isCustomAgency}
                    >
                      <option value="" disabled>
                        {agencies.length === 0
                          ? "No agencies loaded. Refresh the page to retry."
                          : "Select an Agency..."}
                      </option>
                      {agencies.map((agency) => (
                        <option key={agency.id} value={agency.id}>
                          {agency.acronym}, {agency.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Portal Dropdown */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                    Portal (Optional)
                  </label>
                  <select
                    value={selectedPortalId}
                    disabled={loadingPortals}
                    onChange={(e) => setSelectedPortalId(e.target.value ? Number(e.target.value) : "")}
                    className="w-full h-[44px] px-3 rounded-[6px] bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[#0a5c38] font-sans"
                  >
                    <option value="">{loadingPortals ? "Loading portals…" : "No specific portal link"}</option>
                    {portals.map((portal) => (
                      <option key={portal.id} value={portal.id}>
                        {portal.name} ({portal.url})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </details>

          {/* Agency logo check — permanent rule (Human Owner 2026-12-12):
              genuine official logo before publishing; initials tile is a
              temporary fallback to flag, never the finished state. */}
          {((!isCustomAgency &&
            selectedAgency &&
            agencyLogoIsInitialsFallback(selectedAgency.acronym, selectedAgency.logo_url)) ||
            (isCustomAgency &&
              customAgencyAcronym.trim() &&
              agencyLogoIsInitialsFallback(customAgencyAcronym, ""))) && (
            <p
              role="alert"
              className="rounded-[8px] bg-amber-500/10 border border-amber-500/40 px-4 py-3 text-xs text-amber-700 dark:text-amber-400 font-sans flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Logo warning: this agency has no official logo in the
                library, so its listing will show a generic initials tile.
                Get the genuine logo from the organisation's official
                website and add it in Admin → Agencies before publishing , 
                initials are a temporary fallback only.
              </span>
            </p>
          )}

          {/* Section 2: Event Type & Job Details */}
          <details open className={`bg-card border border-border rounded-[10px] p-5 shadow-sm [&>*:not(summary)]:mt-4 ${step === 1 ? "" : "hidden"}`}>
            <summary className="flex items-center gap-2 text-sm font-bold text-foreground border-b border-border pb-3 cursor-pointer list-none min-h-[44px]">
              <Briefcase className="h-4 w-4 text-[#0a5c38] dark:text-[#3fb68e]" />
              <span>2. Event Classification & Job Content</span>
            </summary>

            {/* Event Type Selector Pills */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-foreground">Event Category</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3 gap-2">
                {EVENT_TYPES.map((type) => {
                  const isSelected = eventType === type.id;
                  return (
                    <button
                      key={type.id}
                      type="button"
                      onClick={() => setEventType(type.id)}
                      className={cn(
                        "p-3 rounded-[8px] border text-left transition-all cursor-pointer flex flex-col justify-between h-full",
                        isSelected
                          ? "border-[#0a5c38] dark:border-[#3fb68e] bg-[#0a5c38]/5 dark:bg-[#3fb68e]/10 ring-1 ring-[#0a5c38] dark:ring-[#3fb68e]"
                          : "border-border bg-background hover:bg-muted/50"
                      )}
                    >
                      <span className="text-xs font-bold text-foreground block">{type.label}</span>
                      <span className="text-[10px] text-muted-foreground mt-1 block leading-tight">
                        {type.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Job Title */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                <span>Job Title / Headline <span className="text-destructive">*</span></span>
                <span className="text-[11px] text-muted-foreground font-normal">e.g. NCS 2026 General Officer Recruitment Open</span>
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Nigeria Customs Service (NCS) 2026 General Recruitment Open"
                className="w-full h-10 px-3 rounded-[6px] bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[#0a5c38] font-sans"
                required
              />
            </div>

            {/* Deadline & Application URL */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                  Application Deadline
                </label>
                <input
                  type="text"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  placeholder="DD Month YYYY"
                  className="w-full h-10 px-3 rounded-[6px] bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[#0a5c38] font-sans"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                  <Globe className="h-3.5 w-3.5 text-muted-foreground" />
                  Official Source / Application URL *
                </label>
                <input
                  type="url"
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="https://recruitment.customs.gov.ng"
                  required
                  className="w-full h-10 px-3 rounded-[6px] bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[#0a5c38] font-sans"
                />
                <span className="text-[11px] text-muted-foreground block">Exact announcement page on the agency's registered official domain. Required to publish.</span>
              </div>
            </div>

            {/* Structured content — one field per section */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Intro (2–3 plain sentences)</label>
              <textarea value={intro} onChange={(e) => setIntro(e.target.value)} rows={2}
                placeholder="Who is recruiting, what roles, where."
                className="w-full p-3 rounded-[6px] bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[#0a5c38] font-sans" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Positions summary (short, for the top box)</label>
                <input type="text" value={positionsSummary} onChange={(e) => setPositionsSummary(e.target.value)}
                  placeholder="e.g. 54 academic + 7 non-teaching units"
                  className="w-full h-10 px-3 rounded-[6px] bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[#0a5c38] font-sans" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Apply URL (if different from source)</label>
                <input type="url" value={applyUrl} onChange={(e) => setApplyUrl(e.target.value)}
                  placeholder="https://agency.gov.ng/apply"
                  className="w-full h-10 px-3 rounded-[6px] bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[#0a5c38] font-sans" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Advert published date</label>
                <input type="date" value={advertDate} onChange={(e) => setAdvertDate(e.target.value)}
                  className="w-full h-10 px-3 rounded-[6px] bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[#0a5c38] font-sans" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Real closing date</label>
                <input type="date" value={closingDate} onChange={(e) => setClosingDate(e.target.value)}
                  className="w-full h-10 px-3 rounded-[6px] bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[#0a5c38] font-sans" />
                <span className="text-[11px] text-muted-foreground block">From the advert itself, never calculated from our post date.</span>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="create-job-state" className="text-xs font-semibold text-foreground">State</label>
                <select
                  id="create-job-state"
                  value={locationState}
                  onChange={(e) => setLocationState(e.target.value)}
                  className="w-full h-10 px-3 rounded-[6px] bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[#0a5c38] font-sans cursor-pointer"
                >
                  <option value="">Not set</option>
                  {NIGERIAN_STATES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Location</label>
                <input type="text" value={location} onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Otukpo, Benue State"
                  className="w-full h-10 px-3 rounded-[6px] bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[#0a5c38] font-sans" />
              </div>
            </div>
            {([
              ["Positions available (one per line)", positions, setPositions, "Lecturer I\nNursing Officer\nDriver"],
              ["Who can apply (one requirement per line)", whoCanApply, setWhoCanApply, "Degree in relevant field\nNYSC discharge or exemption"],
              ["How to apply (one step per line)", howToApply, setHowToApply, "Open the official portal\nComplete the form\nSubmit before the closing date"],
              ["What to submit (checklist, one per line)", whatToSubmit, setWhatToSubmit, "CV\nCertificates\nNIN slip"],
              ["Requirements summary (short, for records)", requirements, setRequirements, "B.Sc/HND, NYSC, practising licence"],
            ] as const).map(([label, value, setter, placeholder]) => (
              <div key={label} className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">{label}</label>
                <textarea value={value} onChange={(e) => setter(e.target.value)} rows={3} placeholder={placeholder}
                  className="w-full p-3 rounded-[6px] bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[#0a5c38] font-sans" />
              </div>
            ))}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Deadline note</label>
              <textarea value={deadlineNote} onChange={(e) => setDeadlineNote(e.target.value)} rows={2}
                placeholder="Advert published 20 November 2026. Applications close 1 January 2027."
                className="w-full p-3 rounded-[6px] bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[#0a5c38] font-sans" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Important (warning box)</label>
              <textarea value={important} onChange={(e) => setImportant(e.target.value)} rows={2}
                className="w-full p-3 rounded-[6px] bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[#0a5c38] font-sans" />
            </div>
            <ImageUpload
              kind="cover"
              label="Cover image"
              onChange={setCoverDataUrl}
              hint="Clean flat illustration, Nigerian people, white background, emerald accent, no text or logos."
            />
          </details>

          {/* Section 3: Publishing Options & Dispatch */}
          <details open className={`bg-card border border-border rounded-[10px] p-5 shadow-sm [&>*:not(summary)]:mt-4 ${step === 2 ? "" : "hidden"}`}>
            <summary className="flex items-center gap-2 text-sm font-bold text-foreground border-b border-border pb-3 cursor-pointer list-none min-h-[44px]">
              <ShieldCheck className="h-4 w-4 text-[#0a5c38] dark:text-[#3fb68e]" />
              <span>3. Trust Score & Publishing Controls</span>
            </summary>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
              {/* Status Radio */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-foreground block">Initial Status</label>
                <div className="space-y-2 font-sans">
                  {canPublishAlerts && (
                  <label className="flex min-h-[44px] items-center gap-2.5 cursor-pointer text-xs rounded-[6px] px-1">
                    <input
                      type="radio"
                      name="status"
                      value="APPROVED"
                      checked={status === "APPROVED"}
                      onChange={() => setStatus("APPROVED")}
                      className="text-[#0a5c38] focus:ring-[#0a5c38]"
                    />
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">APPROVED</span>
                    <span className="text-muted-foreground">(Publish live to public users immediately)</span>
                  </label>
                  )}

                  <label className="flex min-h-[44px] items-center gap-2.5 cursor-pointer text-xs rounded-[6px] px-1">
                    <input
                      type="radio"
                      name="status"
                      value="PENDING"
                      checked={status === "PENDING"}
                      onChange={() => setStatus("PENDING")}
                      className="text-amber-600 focus:ring-amber-500"
                    />
                    <span className="font-semibold text-amber-600 dark:text-amber-400">PENDING</span>
                    <span className="text-muted-foreground">(Save to admin queue for team review)</span>
                  </label>

                  <label className="flex min-h-[44px] items-center gap-2.5 cursor-pointer text-xs rounded-[6px] px-1">
                    <input
                      type="radio"
                      name="status"
                      value="HELD"
                      checked={status === "HELD"}
                      onChange={() => setStatus("HELD")}
                      className="text-purple-600 focus:ring-purple-500"
                    />
                    <span className="font-semibold text-purple-600 dark:text-purple-400">HELD</span>
                    <span className="text-muted-foreground">(Hold for further verification)</span>
                  </label>
                </div>
              </div>

              {/* Trust Score Slider */}
              <div className="space-y-2 bg-muted/30 p-3 rounded-[8px] border border-border">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>Trust Score</span>
                  <span className="font-mono text-[#0a5c38] dark:text-[#3fb68e] font-bold text-sm">
                    {trustScore}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={trustScore}
                  onChange={(e) => setTrustScore(Number(e.target.value))}
                  className="w-full accent-[#0a5c38]"
                />
                <span className="text-[11px] text-muted-foreground block">
                  {trustScore >= 90
                    ? "90+, verified only with evidence: approved + official source + verified date"
                    : trustScore >= 70
                    ? "Likely Official"
                    : "Unconfirmed / Custom Notice"}
                </span>
              </div>
            </div>

            {/* Submission & Trust Controls */}
            {status === "PENDING" && (
              <div className="space-y-2 rounded-[8px] border border-border bg-muted/20 p-3">
                <label className="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={submitForReview}
                    onChange={(e) => setSubmitForReview(e.target.checked)}
                    className="rounded accent-[#0a5c38]"
                  />
                  <span>Mark as <strong>In Review</strong> immediately for independent approval</span>
                </label>
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="job-evidence-notes" className="text-xs font-semibold text-foreground block">
                Verification Evidence Notes (Internal Audit)
              </label>
              <textarea
                id="job-evidence-notes"
                rows={2}
                value={evidenceNotes}
                onChange={(e) => setEvidenceNotes(e.target.value)}
                placeholder="Official gazette page, press release ref, portal check notes..."
                className="w-full p-2.5 bg-background border border-border rounded-[6px] text-xs text-foreground focus:outline-none focus:border-primary"
              />
            </div>

            {/* Subscriber Notification Checkbox */}
            {status === "APPROVED" && (
              <div className="pt-2 border-t border-border">
                <label className="flex items-start gap-3 cursor-pointer p-3 rounded-[8px] bg-[#0a5c38]/5 dark:bg-[#3fb68e]/10 border border-[#0a5c38]/20">
                  <input
                    type="checkbox"
                    checked={notifySubscribers}
                    onChange={(e) => setNotifySubscribers(e.target.checked)}
                    className="mt-0.5 rounded text-[#0a5c38] focus:ring-[#0a5c38]"
                  />
                  <div>
                    <span className="text-xs font-bold text-foreground block flex items-center gap-1.5">
                      <Megaphone className="h-3.5 w-3.5 text-[#0a5c38] dark:text-[#3fb68e]" />
                      Notify Subscribers Immediately
                    </span>
                    <span className="text-[11px] text-muted-foreground block mt-0.5">
                      Post to the Telegram channel and notify matching keyword subscribers via email and dashboard alerts.
                    </span>
                  </div>
                </label>
              </div>
            )}
          </details>

          {/* Final review — publishing checklist (Owner rule 2026-12-12) */}
          <div className={`bg-card border border-border rounded-[10px] p-5 space-y-3 shadow-sm ${step === 3 ? "" : "hidden"}`}>
            <div className="flex items-center gap-2 text-sm font-bold text-foreground border-b border-border pb-3">
              <CheckCircle2 className="h-4 w-4 text-[#0a5c38] dark:text-[#3fb68e]" />
              <span>4. Final Review Before Publishing</span>
            </div>
            <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
              <div><dt className="font-semibold text-muted-foreground">Agency</dt><dd className="break-words">{isCustomAgency ? customAgencyName || "Not entered" : selectedAgency?.name || "Not selected"}</dd></div>
              <div><dt className="font-semibold text-muted-foreground">Title</dt><dd className="break-words">{title || "Not entered"}</dd></div>
              <div><dt className="font-semibold text-muted-foreground">Event</dt><dd>{EVENT_TYPES.find((t) => t.id === eventType)?.label || eventType}</dd></div>
              <div><dt className="font-semibold text-muted-foreground">Status</dt><dd>{status}{status === "APPROVED" && notifySubscribers ? " with subscriber notification" : ""}</dd></div>
              <div><dt className="font-semibold text-muted-foreground">Advert date</dt><dd>{advertDate || "Not entered"}</dd></div>
              <div><dt className="font-semibold text-muted-foreground">Closing date</dt><dd>{closingDate || deadline || "Not entered"}</dd></div>
              <div className="sm:col-span-2"><dt className="font-semibold text-muted-foreground">Official source</dt><dd className="break-all">{sourceUrl || "Not entered"}</dd></div>
              <div className="sm:col-span-2"><dt className="font-semibold text-muted-foreground">Apply URL</dt><dd className="break-all">{applyUrl || "Same as source or not entered"}</dd></div>
              <div><dt className="font-semibold text-muted-foreground">Location</dt><dd>{[location, locationState].filter(Boolean).join(", ") || "Not entered"}</dd></div>
              <div><dt className="font-semibold text-muted-foreground">Cover</dt><dd>{coverDataUrl ? "Cover attached" : "No cover attached"}</dd></div>
              <div><dt className="font-semibold text-muted-foreground">Evidence notes</dt><dd>{evidenceNotes.trim() ? "Added" : "Not added"}</dd></div>
            </dl>
            <ul className="text-xs space-y-1.5 font-sans">
              {[
                ["Agency selected", Boolean(isCustomAgency ? customAgencyName.trim() : selectedAgencyId)],
                ["Official logo (not initials)", Boolean(!isCustomAgency && selectedAgency && !agencyLogoIsInitialsFallback(selectedAgency.acronym, selectedAgency.logo_url))],
                ["Headline", Boolean(title.trim())],
                ["No em dashes (—) in visible copy", !hasEmDashInCopy],
                ["Exact official announcement URL (not homepage)", Boolean(sourceUrl.trim())],
                ["Advert published date", Boolean(advertDate)],
                ["Real closing date / deadline", Boolean(closingDate || deadline.trim())],
                ["Who can apply", Boolean(whoCanApply.trim())],
                ["How to apply", Boolean(howToApply.trim())],
              ].map(([label, ok]) => (
                <li key={String(label)} className="flex items-center gap-2">
                  <span aria-hidden>{ok ? "✓" : "○"}</span>
                  <span className={ok ? "text-foreground" : "text-muted-foreground"}>{label}{ok ? "" : ", missing"}</span>
                </li>
              ))}
            </ul>
            <p className="text-[11px] text-muted-foreground">APPROVED is blocked until essentials are complete. A trust score alone never labels a listing verified, evidence does.</p>
          </div>
          <FormStepFooter
            currentStep={step}
            totalSteps={JOB_STEPS.length}
            onBack={() => { setStep((value) => Math.max(0, value - 1)); setStepError(""); }}
            onNext={goNext}
            submitLabel={status === "APPROVED" ? "Publish Job Post" : "Save Draft"}
            submitting={submitting}
          />
        </form>

        {/* Right Column: Live Card Preview */}
        <div className="xl:col-span-5 xl:sticky xl:top-6 xl:max-h-[calc(100vh-48px)] xl:overflow-y-auto space-y-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Eye className="h-4 w-4 text-[#0a5c38] dark:text-[#3fb68e]" />
              Live Public Card Preview
            </span>
            <span className="text-[10px] bg-muted px-2 py-0.5 rounded text-muted-foreground font-mono">
              /jobs Component
            </span>
          </div>

          {/* Job Card Simulation */}
          <div className="bg-card border border-border rounded-[12px] p-5 space-y-4 shadow-md relative overflow-hidden transition-all">
            {/* Top Green Accent line */}
            <div className="absolute top-0 left-0 right-0 h-1 bg-[#0a5c38] dark:bg-[#3fb68e]" />

            {/* Agency Badge Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-full bg-muted border border-border flex items-center justify-center font-bold text-xs text-primary">
                  {(isCustomAgency
                    ? customAgencyAcronym.trim() || customAgencyName.trim()
                    : selectedAgency?.acronym || selectedAgency?.name)?.[0]?.toUpperCase() || "A"}
                </div>
                <div>
                  <span className="text-xs font-bold text-foreground block">
                    {isCustomAgency
                      ? customAgencyName.trim() || "Custom Agency Name..."
                      : selectedAgency?.name || "Select an Agency..."}
                  </span>
                  <span className="text-[10px] text-muted-foreground font-mono">
                    {isCustomAgency
                      ? customAgencyAcronym.trim() || "CUSTOM"
                      : selectedAgency?.acronym || "AGENCY"}
                  </span>
                </div>
              </div>

              {/* Event Badge */}
              <span
                className={cn(
                  "text-[10px] font-bold uppercase px-2 py-0.5 rounded-[4px] border font-sans",
                  EVENT_TYPES.find((t) => t.id === eventType)?.badgeBg || "bg-muted text-muted-foreground"
                )}
              >
                {EVENT_TYPES.find((t) => t.id === eventType)?.label || "RECRUITMENT OPEN"}
              </span>
            </div>

            {/* Job Title */}
            <div>
              <h3 className="text-base font-bold text-foreground leading-snug">
                {title || "Your headline will appear here"}
              </h3>
            </div>

            {/* Meta Tags */}
            <div className="space-y-2 pt-1">
              {deadline && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Calendar className="h-3.5 w-3.5 text-[#0a5c38] dark:text-[#3fb68e] shrink-0" />
                  <span>
                    Deadline: <strong className="text-foreground">{deadline}</strong>
                  </span>
                </div>
              )}

              {positions && (
                <div className="flex items-start gap-2 text-xs text-muted-foreground">
                  <Briefcase className="h-3.5 w-3.5 text-[#0a5c38] dark:text-[#3fb68e] shrink-0 mt-0.5" />
                  <span className="line-clamp-2">
                    Positions: <strong className="text-foreground">{positions}</strong>
                  </span>
                </div>
              )}

              {requirements && (
                <div className="flex items-start gap-2 text-xs text-muted-foreground">
                  <FileText className="h-3.5 w-3.5 text-[#0a5c38] dark:text-[#3fb68e] shrink-0 mt-0.5" />
                  <span className="line-clamp-2">
                    Requirements: <strong className="text-foreground">{requirements}</strong>
                  </span>
                </div>
              )}
            </div>

            {composedDescription && (
              <div className="pt-3 border-t border-border">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Structured description preview</span>
                <pre className="mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-[8px] bg-[#f5f5f7] dark:bg-white/[0.06] p-3 text-[12px] leading-relaxed text-foreground">{composedDescription}</pre>
              </div>
            )}

            {/* Footer Trust Bar */}
            <div className="pt-3 border-t border-border flex items-center justify-between text-xs">
              <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold text-[11px]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{trustScore}% {trustScore >= 90 ? "Verified only if evidence complete" : trustScore >= 70 ? "Likely Official, not fully verified" : "Unconfirmed"}</span>
              </div>
              <span className="text-[11px] text-muted-foreground font-mono">Ref: assigned on publish</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
