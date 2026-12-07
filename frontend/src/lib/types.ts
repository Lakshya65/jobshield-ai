export type RiskLevel = 'low' | 'moderate' | 'high' | 'very_high'

export interface Profile {
  headline: string | null
  institution: string | null
  location: string | null
  phone: string | null
  email_alerts: boolean
  alert_threshold: number
  risk_thresholds: { moderate: number; high: number; very_high: number }
}

export interface User {
  id: number
  email: string
  full_name: string
  role: 'user' | 'admin'
  is_active: boolean
  auth_provider: string
  created_at: string
  last_login: string | null
  profile: Profile | null
  scan_count?: number
}

export interface Indicator {
  id: string
  category: string
  label: string
  severity: 'info' | 'low' | 'medium' | 'high'
  points: number
  explanation: string
  matches: string[]
  strong: boolean
}

export interface Evidence {
  check: string
  status: 'pass' | 'warn' | 'fail' | 'unknown' | 'missing'
  detail: string
  source: string
}

export interface Report {
  risk_score: number
  risk_level: RiskLevel
  risk_label: string
  classification: string
  thresholds: { moderate: number; high: number; very_high: number }
  disclaimer: string
  analysis_mode: 'full' | 'demo_model' | 'rules_only'
  analysis_mode_note: string
  components: { name: string; key: string; score: number; weight: number }[]
  ml: {
    available: boolean
    fraud_probability: number | null
    confidence: number | null
    model_version: string | null
    algorithm: string | null
    is_demo: boolean
    top_terms: { term: string; impact: number; direction: 'fraud' | 'legitimate' }[]
    note: string
  }
  indicators: Indicator[]
  suspicious_keywords: string[]
  payment_request: { detected: boolean; matches: string[] }
  salary_analysis: { claims: { text: string; monthly_inr_estimate: number }[]; entry_level_context: boolean; assessment: string }
  company_verification: {
    name: string | null
    website: string | null
    domain: string | null
    https_ok: boolean | null
    domain_age_days: number | null
    trust_score: number | null
    evidence: Evidence[]
  }
  recruiter_verification: { evidence: Evidence[]; contacts: { emails: string[]; phones: string[]; urls: string[] } }
  missing_information: string[]
  document: null | {
    type: 'pdf' | 'image'
    filename: string
    page_count?: number
    clauses: { id: string; label: string; excerpt: string }[]
    document_notes: string[]
    links?: string[]
  }
  explanation: string
  recommendations: string[]
  source?: { url: string; structured_data_found: boolean }
}

export interface ScanSummary {
  id: number
  title: string
  company_name: string | null
  source_type: string
  risk_score: number
  risk_level: RiskLevel
  risk_label: string
  classification: string
  analysis_mode: string
  created_at: string
  imported_job_id: number | null
}

export interface Scan extends ScanSummary {
  input_excerpt: string
  report: Report
  ml_probability: number | null
  ml_confidence: number | null
  model_version: string | null
}

export interface Job {
  id: number
  title: string
  company_name: string | null
  location: string | null
  salary: string | null
  employment_type: string | null
  description: string
  listing_url: string | null
  date_posted: string | null
  imported_at: string
  platform: string
  platform_slug: string | null
  scan_status: 'pending' | 'scanned' | 'failed'
  risk_score: number | null
  risk_level: RiskLevel | null
  latest_scan_id: number | null
  is_demo: boolean
}

export interface Integration {
  id: number
  status: 'connected' | 'disconnected' | 'awaiting_authorization' | 'error'
  method: string
  feed_url: string | null
  auto_scan: boolean
  sync_interval_minutes: number | null
  last_sync_at: string | null
  last_error: string | null
  has_token: boolean
  connected_at: string
}

export interface Board {
  id: number
  slug: string
  name: string
  website: string
  description: string
  support_level: 'api_available' | 'integration_pending' | 'manual_import'
  methods: string[]
  supports_scheduled_sync: boolean
  is_enabled: boolean
  status_note: string
  status_label: string
  api_configured: boolean
  integration: Integration | null
  stats: { jobs_imported: number; jobs_scanned: number; suspicious_found: number }
  connected_users?: number
  awaiting_authorization?: number
}

export interface Notification {
  id: number
  kind: string
  title: string
  message: string
  link: string | null
  is_read: boolean
  created_at: string
}

export interface FraudReport {
  id: number
  report_type: 'job' | 'recruiter'
  company_name: string | null
  recruiter_contact: string | null
  job_title: string | null
  listing_url: string | null
  category: string
  description: string
  evidence_count: number
  status: 'pending' | 'verified' | 'rejected'
  admin_notes: string | null
  job_scan_id: number | null
  created_at: string
  reviewed_at: string | null
  reporter?: { id: number; email: string; full_name: string }
  evidence_files?: string[]
}

export interface Company {
  id: number
  name: string
  website: string | null
  domain: string | null
  domain_age_days: number | null
  https_ok: boolean | null
  trust_score: number | null
  verified_report_count: number
  evidence: Evidence[]
  last_checked_at: string | null
  indicators?: Indicator[]
  platform_stats?: { times_scanned: number; average_risk: number | null }
  community?: { verified_reports: FraudReport[]; pending_unverified_count: number; note: string }
}

export interface Paged<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}
