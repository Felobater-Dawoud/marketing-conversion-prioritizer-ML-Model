"""Streamlit host for the Marketing Conversion Prioritizer luxury fintech application.

Renders the full-bleed React / TypeScript / Tailwind / shadcn Custom Component from
`frontend/dist` and handles live ML inference, validation, batch prioritization, and
on-demand SHAP explanations via `src.inference` and top-level `mcp_utils`.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import streamlit as st
import streamlit.components.v1 as components

import mcp_utils  # noqa: F401 - register module before unpickling calibrated pipeline
from src.inference import (
    DEFAULT_PERSONAS,
    explain_batch_row,
    get_personas_with_scores,
    load_artifacts,
    score_batch_csv,
    score_single_lead,
)

st.set_page_config(
    page_title="Marketing Conversion Prioritizer",
    page_icon="◆",
    layout="wide",
    initial_sidebar_state="collapsed",
)

# Hide default Streamlit chrome & margins so the React UI renders edge-to-edge cleanly
st.markdown(
    """
    <style>
      #MainMenu, header[data-testid="stHeader"], footer,
      [data-testid="stToolbar"], [data-testid="stDecoration"],
      [data-testid="stStatusWidget"], [data-testid="collapsedControl"],
      section[data-testid="stSidebar"] {
        display: none !important;
        visibility: hidden !important;
        height: 0 !important;
      }
      html, body, .stApp, [data-testid="stAppViewContainer"], .main {
        background-color: #FFFFFF !important;
        margin: 0 !important;
        padding: 0 !important;
      }
      .block-container, [data-testid="stMainBlockContainer"],
      .stMain, [data-testid="stMain"],
      [data-testid="stVerticalBlock"], [data-testid="stVerticalBlockBorderWrapper"],
      .element-container, .stElementContainer, [data-testid="stElementContainer"],
      [data-testid="stCustomComponentV1"], .stCustomComponentV1 {
        padding: 0 !important;
        margin: 0 !important;
        width: 100% !important;
        max-width: 100% !important;
        min-width: 0 !important;
      }
      [data-testid="stVerticalBlock"] {
        gap: 0 !important;
      }
      iframe, iframe[title*="mcp_prioritizer"] {
        display: block !important;
        width: 100% !important;
        min-width: 100% !important;
        max-width: 100% !important;
        border: none !important;
      }
    </style>
    """,
    unsafe_allow_html=True,
)


@st.cache_resource(show_spinner=False)
def get_engine() -> dict[str, Any]:
    """Load model pipeline, SHAP background, metadata, sample CSV, and scored personas once."""
    model, background, metadata, sample_csv_path = load_artifacts(ROOT / "artifacts")
    personas = get_personas_with_scores(model, background, metadata)
    return {
        "model": model,
        "background": background,
        "metadata": metadata,
        "sample_csv_path": sample_csv_path,
        "personas": personas,
    }


def get_frontend_component():
    dev_url = os.environ.get("MCP_DEV_URL")
    if dev_url:
        return components.declare_component("mcp_prioritizer", url=dev_url)
    dist_dir = ROOT / "frontend" / "dist"
    if not dist_dir.exists() or not (dist_dir / "index.html").exists():
        st.error(
            "Frontend bundle not found at `frontend/dist`. Run `cd frontend && npm install && npm run build` first."
        )
        st.stop()
    return components.declare_component("mcp_prioritizer", path=str(dist_dir))


def main() -> None:
    engine = get_engine()
    model = engine["model"]
    background = engine["background"]
    metadata = engine["metadata"]
    sample_csv_path: Path = engine["sample_csv_path"]
    personas = engine["personas"]

    # Initialize session state with live single lead AND auto-loaded 200-row demo campaign
    if "initialized" not in st.session_state:
        default_lead = dict(DEFAULT_PERSONAS[1]["lead"])  # Active Salaried default
        demo_csv_text = sample_csv_path.read_text(encoding="utf-8")
        demo_batch_res, demo_batch_df = score_batch_csv(
            demo_csv_text, "sample_leads.csv", model, metadata
        )
        st.session_state["initialized"] = True
        st.session_state["last_request_id"] = None
        st.session_state["single_lead"] = default_lead
        st.session_state["single_result"] = score_single_lead(default_lead, model, background, metadata)
        st.session_state["batch_result"] = demo_batch_res
        st.session_state["batch_df"] = demo_batch_df
        st.session_state["row_explanation"] = None

    mcp_component = get_frontend_component()

    payload = {
        "lastRequestId": st.session_state["last_request_id"],
        "metadata": metadata,
        "personas": personas,
        "singleLead": st.session_state["single_lead"],
        "singleResult": st.session_state["single_result"],
        "batchResult": st.session_state["batch_result"],
        "rowExplanation": st.session_state["row_explanation"],
    }

    event = mcp_component(payload=payload, key="mcp_prioritizer_root", default=None)

    if isinstance(event, dict):
        req_id = event.get("requestId")
        if req_id and req_id != st.session_state.get("last_request_id"):
            st.session_state["last_request_id"] = req_id
            action = event.get("type")

            if action == "score_single":
                lead = event.get("lead", {})
                st.session_state["single_lead"] = lead
                st.session_state["single_result"] = score_single_lead(lead, model, background, metadata)

            elif action == "load_demo_batch":
                csv_text = sample_csv_path.read_text(encoding="utf-8")
                res, df_cache = score_batch_csv(csv_text, "sample_leads.csv", model, metadata)
                st.session_state["batch_result"] = res
                st.session_state["batch_df"] = df_cache
                st.session_state["row_explanation"] = None

            elif action == "score_batch":
                csv_text = str(event.get("csvText", ""))
                filename = str(event.get("filename", "uploaded_campaign.csv"))
                res, df_cache = score_batch_csv(csv_text, filename, model, metadata)
                st.session_state["batch_result"] = res
                st.session_state["batch_df"] = df_cache
                st.session_state["row_explanation"] = None

            elif action == "clear_batch":
                st.session_state["batch_result"] = None
                st.session_state["batch_df"] = None
                st.session_state["row_explanation"] = None

            elif action == "explain_batch_row":
                row_idx = int(event.get("rowIdx", -1))
                st.session_state["row_explanation"] = explain_batch_row(
                    st.session_state.get("batch_df"),
                    row_idx,
                    model,
                    background,
                    metadata,
                )

            st.rerun()


if __name__ == "__main__":
    main()
