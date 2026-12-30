"""Pharmapath Pathology Lab website (English / Marathi), served inside a Streamlit app."""
import streamlit as st
import streamlit.components.v1 as components

st.set_page_config(page_title="Pharmapath Pathology Lab", page_icon="🧪", layout="wide")
st.markdown(
    "<style>header,footer,#MainMenu{visibility:hidden}.block-container{padding:0;max-width:100%}</style>",
    unsafe_allow_html=True,
)
lang = st.query_params.get("lang", "en")
components.iframe(f"app/static/site/index.html?lang={lang}", height=2400, scrolling=True)
