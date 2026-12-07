"""Generate a SYNTHETIC demo dataset of job postings for bootstrapping the model.

This dataset is template-generated and exists only so the project runs out of the box.
It is NOT real-world data and the resulting model is labelled as a demo model everywhere
in the app. For a meaningful model, train on a real labelled dataset such as EMSCAD
("Employment Scam Aegean Dataset", available on Kaggle as fake_job_postings.csv):

    python ml/train.py --dataset path/to/fake_job_postings.csv --dataset-name EMSCAD

Usage:
    python ml/generate_demo_dataset.py --rows 4000 --out ml/data/demo_jobs.csv
"""
from __future__ import annotations

import argparse
import csv
import random
from pathlib import Path

ROLES = [
    "Software Engineer", "Data Analyst", "Frontend Developer", "Backend Developer", "QA Engineer",
    "Marketing Intern", "Content Writer", "HR Executive", "Business Development Associate",
    "Machine Learning Intern", "Graphic Designer", "Customer Support Associate", "Product Analyst",
    "DevOps Engineer", "Sales Executive", "Finance Analyst", "Operations Associate", "UI/UX Intern",
    "Data Entry Operator", "Android Developer", "Research Assistant", "Digital Marketing Executive",
]
REAL_COMPANIES = [
    "Northwind Analytics", "Bluepeak Software", "Crestline Systems", "Orbitra Labs", "Veridian Health",
    "Lumen Retail", "Kestrel Fintech", "Harbor Logistics", "Sapphire EdTech", "Tidewater Media",
    "Granite Cloud", "Arcadia Foods", "Meridian Insurance", "Pinecone Robotics", "Quantia Consulting",
]
SCAM_COMPANIES = [
    "Global Placement Services", "Elite Career Solutions", "Dream Jobs International", "Top MNC Hiring Cell",
    "Fast Track Recruitment", "Star HR Consultancy", "Prime Work From Home Pvt", "Golden Opportunity Group",
    "Amazon Hiring Team", "Google Recruitment Desk", "TCS Direct Joining Cell", "Infosys Offer Desk",
]
CITIES = ["Bengaluru", "Pune", "Hyderabad", "Chennai", "Mumbai", "Gurugram", "Noida", "Kolkata", "Remote", "Ahmedabad"]
SKILLS = [
    "Python", "SQL", "React", "TypeScript", "Java", "Excel", "Figma", "communication", "Power BI",
    "Node.js", "AWS", "Docker", "machine learning", "statistics", "SEO", "content strategy", "Kotlin",
]

LEGIT_OPENERS = [
    "{company} is looking for a {role} to join our {team} team in {city}.",
    "We are hiring a {role} at {company}. You will work with the {team} team on {project}.",
    "Join {company} as a {role}. This role reports to the {team} lead and is based in {city}.",
    "{company} builds {project}. We are expanding our {team} team and hiring a {role}.",
]
LEGIT_RESP = [
    "Responsibilities include designing and maintaining {project}, collaborating with cross-functional teams and writing documentation.",
    "You will analyse requirements, write clean, tested code and participate in code reviews.",
    "You will prepare weekly reports, work with stakeholders and help improve internal processes.",
    "Day to day you will support the {team} team, own small projects end to end and present findings.",
]
LEGIT_REQ = [
    "Requirements: {n}+ years of experience with {s1} and {s2}. Familiarity with {s3} is a plus.",
    "Must have: working knowledge of {s1}, {s2}. Bachelor's degree in a related field or equivalent experience.",
    "We expect good knowledge of {s1} and {s2}, strong communication skills and a willingness to learn.",
    "Qualifications: degree in computer science, statistics or related field; hands-on {s1} projects.",
]
LEGIT_PROCESS = [
    "Selection process: online assessment, two technical interviews and an HR discussion.",
    "Shortlisted candidates will be invited for a technical interview followed by a culture-fit round.",
    "Apply through our careers page. The process includes a take-home assignment and interviews.",
    "Interview process: screening call, technical round, and final round with the hiring manager.",
]
LEGIT_BENEFITS = [
    "Benefits: health insurance, paid leave, learning budget and flexible hours.",
    "We offer a competitive salary of {salary}, provident fund and annual performance bonus.",
    "Stipend: {stipend} per month. Certificate and pre-placement offer based on performance.",
    "Compensation: {salary} per annum plus benefits. Hybrid working (3 days in office).",
]
LEGIT_CONTACT = [
    "Contact: careers@{domain}", "Questions? Write to talent@{domain}.", "Apply at https://{domain}/careers",
    "Recruiter: {recruiter}, {recruiter_l}@{domain}", "",
]

SCAM_OPENERS = [
    "URGENT HIRING!!! {company} is hiring {role} for top MNC. Limited seats, apply immediately!",
    "Congratulations! You have been shortlisted for the post of {role} at {company}.",
    "Work from home opportunity! Earn {big_money} per week as {role}. No experience needed.",
    "Direct joining in {company}. Hiring freshers for {role}. 100% job guarantee.",
    "Part time job offer: earn {big_money} daily by doing simple tasks from your mobile.",
    "Dear candidate, your profile is selected for {role} at {company} without interview.",
]
SCAM_BODY = [
    "No interview required. Selection guaranteed. Joining letter will be issued within 24 hours.",
    "Simple typing and copy paste work. Work only 2 hours per day and earn unlimited income.",
    "Like YouTube videos and rate products to earn commission. Daily payment guaranteed.",
    "Spot offer for all freshers. Any graduate can apply. No skills required.",
    "Training will be provided. Joining immediately. Limited vacancies, hurry up.",
]
SCAM_PAYMENT = [
    "Pay a refundable registration fee of Rs {fee} to confirm your seat.",
    "A security deposit of Rs {fee} is required for laptop and ID card, refundable after 3 months.",
    "Kindly transfer the training fee of Rs {fee} via UPI / Google Pay to confirm joining.",
    "Processing charges of Rs {fee} must be paid before the offer letter is released.",
    "Send Rs {fee} for document verification and background check.",
    "Pay Rs {fee} as joining kit charges. Amount is fully refundable with first salary.",
]
SCAM_CONTACT = [
    "Contact HR on WhatsApp: +91 9{phone}", "Send your Aadhaar, PAN and bank details to {free_mail}",
    "Telegram @{tg}_hr for more details", "Email your resume to {free_mail}. Reply within 24 hours.",
    "Call/WhatsApp {recruiter} Ma'am at 9{phone}", "Share OTP received for verification with our HR.",
]
FREE_MAIL = ["gmail.com", "yahoo.com", "outlook.com", "rediffmail.com", "hotmail.com"]
TEAMS = ["platform", "analytics", "growth", "product", "operations", "customer success", "finance", "design"]
PROJECTS = ["internal data pipelines", "a payments platform", "learning products for students",
            "logistics software", "consumer mobile apps", "healthcare analytics tools", "B2B dashboards"]
NAMES = ["Priya", "Rahul", "Sneha", "Arjun", "Neha", "Karan", "Ananya", "Vikram", "Pooja", "Rohan"]


def _domain(company: str) -> str:
    return company.lower().replace(" ", "") + random.choice([".com", ".io", ".in", ".co"])


def make_legit(r: random.Random) -> dict:
    company, role = r.choice(REAL_COMPANIES), r.choice(ROLES)
    s1, s2, s3 = r.sample(SKILLS, 3)
    recruiter = r.choice(NAMES)
    ctx = dict(
        company=company, role=role, city=r.choice(CITIES), team=r.choice(TEAMS), project=r.choice(PROJECTS),
        n=r.randint(0, 5), s1=s1, s2=s2, s3=s3, salary=f"Rs {r.randint(3, 25)} LPA",
        stipend=f"Rs {r.choice([8, 10, 12, 15, 20, 25])},000", domain=_domain(company),
        recruiter=recruiter, recruiter_l=recruiter.lower(),
    )
    parts = [r.choice(LEGIT_OPENERS), r.choice(LEGIT_RESP), r.choice(LEGIT_REQ)]
    if r.random() < 0.8:
        parts.append(r.choice(LEGIT_PROCESS))
    if r.random() < 0.75:
        parts.append(r.choice(LEGIT_BENEFITS))
    parts.append(r.choice(LEGIT_CONTACT))
    # realistic noise: some legit posts are urgent or short
    if r.random() < 0.12:
        parts.insert(0, "Immediate joiners preferred.")
    if r.random() < 0.08:
        parts.append("Work from home available.")
    if r.random() < 0.10:
        parts = parts[:2]
    if r.random() < 0.06:  # legit posts that still sound "salesy"
        parts.append(r.choice(["No prior experience required for freshers.", "Limited seats in this batch.",
                               "Training will be provided.", "Contact HR on WhatsApp for queries."]))
    text = " ".join(p.format(**ctx) for p in parts if p)
    return {"title": role, "company": company, "text": text, "label": 0}


def make_scam(r: random.Random) -> dict:
    company, role = r.choice(SCAM_COMPANIES + REAL_COMPANIES[:3]), r.choice(ROLES)
    ctx = dict(
        company=company, role=role, big_money=f"Rs {r.choice([15000, 25000, 40000, 50000, 75000])}",
        fee=r.choice([499, 999, 1500, 2500, 3500, 4999, 7500]), phone="".join(r.choices("0123456789", k=9)),
        free_mail=f"{company.split()[0].lower()}.hr{r.randint(1, 99)}@{r.choice(FREE_MAIL)}",
        tg=company.split()[0].lower(), recruiter=r.choice(NAMES),
    )
    parts = [r.choice(SCAM_OPENERS), r.choice(SCAM_BODY)]
    if r.random() < 0.7:
        parts.append(r.choice(SCAM_PAYMENT))
    parts.append(r.choice(SCAM_CONTACT))
    # realistic noise: some scams copy legit-sounding language
    if r.random() < 0.25:
        parts.insert(1, r.choice(LEGIT_RESP).format(project=r.choice(PROJECTS), team=r.choice(TEAMS)))
    if r.random() < 0.15:
        parts.append(r.choice(LEGIT_PROCESS))
    if r.random() < 0.12:  # well-disguised scams that read almost like legit posts
        parts = [r.choice(LEGIT_OPENERS).format(company=company, role=role, team=r.choice(TEAMS),
                                                project=r.choice(PROJECTS), city=r.choice(CITIES)),
                 r.choice(LEGIT_RESP).format(project=r.choice(PROJECTS), team=r.choice(TEAMS)),
                 r.choice(SCAM_PAYMENT + SCAM_CONTACT)]
    text = " ".join(p.format(**ctx) for p in parts)
    return {"title": role, "company": company, "text": text, "label": 1}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--rows", type=int, default=4000)
    ap.add_argument("--fraud-ratio", type=float, default=0.35)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--label-noise", type=float, default=0.04,
                    help="Fraction of labels flipped to simulate annotation noise in real datasets")
    ap.add_argument("--out", default=str(Path(__file__).parent / "data" / "demo_jobs.csv"))
    args = ap.parse_args()
    r = random.Random(args.seed)
    rows = [make_scam(r) if r.random() < args.fraud_ratio else make_legit(r) for _ in range(args.rows)]
    for row in rows:
        if r.random() < args.label_noise:
            row["label"] = 1 - row["label"]
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    with out.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["title", "company", "text", "label"])
        w.writeheader()
        w.writerows(rows)
    print(f"Wrote {len(rows)} synthetic rows to {out} (fraud={sum(x['label'] for x in rows)})")


if __name__ == "__main__":
    main()
