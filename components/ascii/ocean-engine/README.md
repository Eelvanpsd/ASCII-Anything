# Ocean engine

An ocean drawn as ASCII on a canvas: fish schools, sharks, mantas, jellyfish and an octopus.
Zero dependencies.

- The sharks and fish schools started from https://github.com/stackedlol/ascii-sharks
  (commit a0074c1) by drewdi, MIT, see LICENSE. That project has sharks only.
- Everything else was built on top for the Oddsy and AvaxHook landing pages: extra shark
  species, jellyfish, mantas, the octopus, culling and light theme support. Comments marked
  "Oddsy:" and "AvaxHook:" show those changes.
- ASCII anything adds `OceanTheme.fish`, a hex colour for the schools.
- Used through `../ascii-ocean.tsx`.
