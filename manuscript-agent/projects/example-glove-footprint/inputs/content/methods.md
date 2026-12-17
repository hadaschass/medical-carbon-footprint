# Methods notes

- Approach: screening-level, attributional, cradle-to-grave LCA, GHG only (kg CO2e, GWP100) following ISO 14040/14044 principles; not third-party reviewed.
- Tool: the open-source Medical Product Carbon Footprint Calculator (Node.js, this repository, src/engine/calculator.js, factor set in src/data/factors.js). (authors: add version tag or commit)
- Functional unit: one examination glove (non-sterile); one pair for sterile surgical gloves.
- Products and masses (from manufacturer-typical values in src/data/products.js):
  - latex exam glove 5.5 g natural rubber latex, 1.0 g cardboard packaging share
  - nitrile exam glove 3.5 g nitrile rubber, 0.8 g packaging
  - vinyl (PVC) exam glove 5.0 g PVC, 0.9 g packaging
  - sterile latex surgical gloves (pair) 20 g latex, 13 g packaging, sterilised
- Stages: raw materials, manufacturing (dipping, using the electricity grid of the producing country: Malaysia for all exam gloves), packaging, sterilisation (surgical gloves only), transport (road 300 km + sea 12,000 km + road 500 km, Asia to hospital), use (none: single use), end of life (gloves incinerated; packaging recycled).
- Uncertainty: fixed ±30 % screening range applied to each total; no Monte Carlo.
- Emission factors: generic secondary factors compiled in factors.js from public LCA literature; (authors: list the primary sources of the factors).
- Generative AI: Claude (Anthropic) was used to draft and review the text; authors checked all content.
