# Source of valley-assets/veg and of rock_n, leaf and turf in valley-assets/tex

Trees, grass, boulders, the rock face, the woods' floor, wild turf and the three sky photos, baked from Poly Haven scans (CC0). Needs Python 3 with
`bpy`, `numpy`, `scipy` and `pillow`, and about 700 MB of downloads. They go to `../ph`, results to `out/`; `wrap.py` writes them
into `valley-assets/`. From this directory:

    mkdir -p ../ph/rk ../ph/sky
    (cd ../ph
     for a in fir_tree_01 fir_sapling_medium tree_small_02 rock_moss_set_01; do python3 -I ../veg/getmodel.py $a blend 1k; done
     for a in grass_medium_01 grass_medium_02 dandelion_01 celandine_01; do python3 -I ../veg/getmodel.py $a blend 2k; done
     python3 -I ../veg/getmap.py fir_sapling_medium/{twigs_diff,twigs_alpha,twigs_nor_gl}/2k/png \
       fir_sapling_medium/branches_diff/1k/png tree_small_02/{leaves_diff,leaves_alpha}/2k/png
     for m in Diffuse nor_gl AO Displacement; do python3 -I ../veg/gettex.py marble_cliff_06 $m 2k jpg; done
     for a in forest_leaves_04 forrest_ground_01; do for m in Diffuse nor_dx Rough; do python3 -I ../veg/gettex.py $a $m 1k jpg; done; done
     cd sky; python3 -I ../../veg/getsky.py table_mountain_1_puresky 8k
     python3 -I ../../veg/getsky.py rustig_koppie_puresky 4k; python3 -I ../../veg/getsky.py kloppenheim_02_puresky 8k)
    for f in atlas_fir fir broad grass rock pack cliff ground; do python3 $f.py; done
    python3 sky.py ../ph/sky/table_mountain_1_puresky_8k.hdr out/veg/sky.jpg 8192 1280 84
    python3 sky.py ../ph/sky/rustig_koppie_puresky_4k.hdr out/veg/skyd.jpg 4096 1024 86
    python3 sky.py ../ph/sky/kloppenheim_02_puresky_8k.hdr out/veg/skyn.jpg 4096 1024 86
    python3 wrap.py
