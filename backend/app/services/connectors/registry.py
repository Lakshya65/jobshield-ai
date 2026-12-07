"""Platform connector definitions.

Status notes describe what is realistically available to an individual student project.
Administrators can edit status notes / support level from the Admin dashboard, and a
developer who obtains partner API access can implement `fetch_api` for that connector.
"""
from __future__ import annotations

import os

from .base import BoardDefinition, Connector, IntegrationNotAvailable, RawJob


class LinkedInConnector(Connector):
    definition = BoardDefinition(
        slug="linkedin", name="LinkedIn", website="https://www.linkedin.com/jobs",
        description="Professional network and job board.",
        support_level="integration_pending", methods=["csv", "url", "oauth"], supports_scheduled_sync=False,
        status_note=("LinkedIn's job APIs are restricted to approved partners, and its terms prohibit scraping. "
                     "Until partner access is configured, import jobs you've saved via CSV or paste listing details manually."),
        api_env_vars=["LINKEDIN_CLIENT_ID", "LINKEDIN_CLIENT_SECRET", "LINKEDIN_PARTNER_JOBS_API"],
    )


class IndeedConnector(Connector):
    definition = BoardDefinition(
        slug="indeed", name="Indeed", website="https://www.indeed.com",
        description="Global job search engine.",
        support_level="integration_pending", methods=["csv", "url", "api"], supports_scheduled_sync=False,
        status_note=("Indeed's job-search APIs require partner approval. Configure INDEED_API_KEY once approved; "
                     "until then use CSV or manual import."),
        api_env_vars=["INDEED_API_KEY"],
    )


class InternshalaConnector(Connector):
    definition = BoardDefinition(
        slug="internshala", name="Internshala", website="https://internshala.com",
        description="Internships and fresher jobs in India.",
        support_level="manual_import", methods=["csv", "url"], supports_scheduled_sync=False,
        status_note="No public listings API is available. Use manual import: paste details or upload a CSV of listings you're considering.",
    )


class SupersetConnector(Connector):
    definition = BoardDefinition(
        slug="superset", name="Superset", website="https://joinsuperset.com",
        description="Campus placement platform used by colleges.",
        support_level="manual_import", methods=["csv", "url"], supports_scheduled_sync=False,
        status_note=("Superset is accessed through your institution. There is no public API; if your placement cell "
                     "permits, export or copy listings into a CSV and import them here."),
    )


class OtherPortalsConnector(Connector):
    definition = BoardDefinition(
        slug="other", name="Other Job Portals", website="",
        description="Company career pages, RSS/Atom/JSON job feeds and any other source you are authorised to use.",
        support_level="api_available", methods=["feed", "csv", "url"], supports_scheduled_sync=True,
        status_note=("Supports public RSS/Atom/JSON job feeds (e.g. a company's careers feed) with scheduled sync, "
                     "plus CSV import and manual URL submission."),
    )


def _env_api_connector(conn: Connector) -> Connector:
    """If partner credentials are configured, mark API available. Implementation is left to the integrator."""
    if conn.api_configured():
        conn.definition.support_level = "api_available"
    return conn


CONNECTORS: dict[str, Connector] = {
    c.definition.slug: _env_api_connector(c)
    for c in [LinkedInConnector(), IndeedConnector(), InternshalaConnector(), SupersetConnector(), OtherPortalsConnector()]
}


def get_connector(slug: str) -> Connector:
    if slug not in CONNECTORS:
        raise IntegrationNotAvailable(f"Unknown job board '{slug}'")
    return CONNECTORS[slug]


__all__ = ["CONNECTORS", "get_connector", "RawJob", "IntegrationNotAvailable", "os"]
