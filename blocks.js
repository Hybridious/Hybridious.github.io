/* blocks.js — block palette database.
 *
 * Each block:
 *   n  namespaced id without "minecraft:"
 *   l  human label
 *   c  average texture colour [r,g,b] (side face, as it reads in-game)
 *   lg legacy [id, data] for the 1.12 .schematic format (absent = 1.13+ only)
 *   v  first version the block exists in (12, 13, 16, 17, 19, 20, 21)
 *   g  true if gravity-affected (falls)
 *   t  true if translucent / non-solid-looking
 */
(function (root) {
    'use strict';

    const F = (id, label, note, blocks) => ({ id, label, note, blocks });

    const FAMILIES = [
        F('concrete', 'Concrete', 'Flat, saturated, no texture noise. The default for clean statues.', [
            { n: 'white_concrete', l: 'White', c: [207, 213, 214], lg: [251, 0], v: 12 },
            { n: 'light_gray_concrete', l: 'Light Gray', c: [125, 125, 115], lg: [251, 8], v: 12 },
            { n: 'gray_concrete', l: 'Gray', c: [55, 58, 62], lg: [251, 7], v: 12 },
            { n: 'black_concrete', l: 'Black', c: [8, 10, 15], lg: [251, 15], v: 12 },
            { n: 'brown_concrete', l: 'Brown', c: [96, 59, 31], lg: [251, 12], v: 12 },
            { n: 'red_concrete', l: 'Red', c: [142, 32, 32], lg: [251, 14], v: 12 },
            { n: 'orange_concrete', l: 'Orange', c: [224, 97, 0], lg: [251, 1], v: 12 },
            { n: 'yellow_concrete', l: 'Yellow', c: [241, 175, 21], lg: [251, 4], v: 12 },
            { n: 'lime_concrete', l: 'Lime', c: [94, 169, 24], lg: [251, 5], v: 12 },
            { n: 'green_concrete', l: 'Green', c: [73, 91, 36], lg: [251, 13], v: 12 },
            { n: 'cyan_concrete', l: 'Cyan', c: [21, 119, 136], lg: [251, 9], v: 12 },
            { n: 'light_blue_concrete', l: 'Light Blue', c: [36, 137, 199], lg: [251, 3], v: 12 },
            { n: 'blue_concrete', l: 'Blue', c: [44, 46, 143], lg: [251, 11], v: 12 },
            { n: 'purple_concrete', l: 'Purple', c: [100, 32, 156], lg: [251, 10], v: 12 },
            { n: 'magenta_concrete', l: 'Magenta', c: [169, 48, 159], lg: [251, 2], v: 12 },
            { n: 'pink_concrete', l: 'Pink', c: [214, 101, 143], lg: [251, 6], v: 12 }
        ]),

        F('powder', 'Concrete Powder', 'Softer pastel versions of concrete. Falls if unsupported.', [
            { n: 'white_concrete_powder', l: 'White', c: [225, 227, 227], lg: [252, 0], v: 12, g: 1 },
            { n: 'light_gray_concrete_powder', l: 'Light Gray', c: [154, 154, 148], lg: [252, 8], v: 12, g: 1 },
            { n: 'gray_concrete_powder', l: 'Gray', c: [76, 81, 85], lg: [252, 7], v: 12, g: 1 },
            { n: 'black_concrete_powder', l: 'Black', c: [25, 26, 31], lg: [252, 15], v: 12, g: 1 },
            { n: 'brown_concrete_powder', l: 'Brown', c: [125, 85, 49], lg: [252, 12], v: 12, g: 1 },
            { n: 'red_concrete_powder', l: 'Red', c: [168, 54, 50], lg: [252, 14], v: 12, g: 1 },
            { n: 'orange_concrete_powder', l: 'Orange', c: [227, 141, 49], lg: [252, 1], v: 12, g: 1 },
            { n: 'yellow_concrete_powder', l: 'Yellow', c: [233, 199, 55], lg: [252, 4], v: 12, g: 1 },
            { n: 'lime_concrete_powder', l: 'Lime', c: [125, 189, 42], lg: [252, 5], v: 12, g: 1 },
            { n: 'green_concrete_powder', l: 'Green', c: [97, 119, 44], lg: [252, 13], v: 12, g: 1 },
            { n: 'cyan_concrete_powder', l: 'Cyan', c: [37, 148, 157], lg: [252, 9], v: 12, g: 1 },
            { n: 'light_blue_concrete_powder', l: 'Light Blue', c: [74, 180, 213], lg: [252, 3], v: 12, g: 1 },
            { n: 'blue_concrete_powder', l: 'Blue', c: [70, 73, 166], lg: [252, 11], v: 12, g: 1 },
            { n: 'purple_concrete_powder', l: 'Purple', c: [132, 56, 177], lg: [252, 10], v: 12, g: 1 },
            { n: 'magenta_concrete_powder', l: 'Magenta', c: [190, 74, 183], lg: [252, 2], v: 12, g: 1 },
            { n: 'pink_concrete_powder', l: 'Pink', c: [228, 153, 181], lg: [252, 6], v: 12, g: 1 }
        ]),

        F('wool', 'Wool', 'Slightly brighter than concrete with a woven texture.', [
            { n: 'white_wool', l: 'White', c: [233, 236, 236], lg: [35, 0], v: 12 },
            { n: 'light_gray_wool', l: 'Light Gray', c: [142, 142, 134], lg: [35, 8], v: 12 },
            { n: 'gray_wool', l: 'Gray', c: [62, 68, 71], lg: [35, 7], v: 12 },
            { n: 'black_wool', l: 'Black', c: [20, 21, 25], lg: [35, 15], v: 12 },
            { n: 'brown_wool', l: 'Brown', c: [114, 71, 40], lg: [35, 12], v: 12 },
            { n: 'red_wool', l: 'Red', c: [160, 39, 34], lg: [35, 14], v: 12 },
            { n: 'orange_wool', l: 'Orange', c: [240, 118, 19], lg: [35, 1], v: 12 },
            { n: 'yellow_wool', l: 'Yellow', c: [248, 198, 39], lg: [35, 4], v: 12 },
            { n: 'lime_wool', l: 'Lime', c: [112, 185, 25], lg: [35, 5], v: 12 },
            { n: 'green_wool', l: 'Green', c: [84, 109, 27], lg: [35, 13], v: 12 },
            { n: 'cyan_wool', l: 'Cyan', c: [21, 137, 145], lg: [35, 9], v: 12 },
            { n: 'light_blue_wool', l: 'Light Blue', c: [58, 175, 217], lg: [35, 3], v: 12 },
            { n: 'blue_wool', l: 'Blue', c: [53, 57, 157], lg: [35, 11], v: 12 },
            { n: 'purple_wool', l: 'Purple', c: [121, 42, 172], lg: [35, 10], v: 12 },
            { n: 'magenta_wool', l: 'Magenta', c: [189, 68, 179], lg: [35, 2], v: 12 },
            { n: 'pink_wool', l: 'Pink', c: [237, 141, 172], lg: [35, 6], v: 12 }
        ]),

        F('terracotta', 'Terracotta', 'Muted, earthy tones. Good for skin and cloth.', [
            { n: 'terracotta', l: 'Plain', c: [152, 94, 67], lg: [172, 0], v: 12 },
            { n: 'white_terracotta', l: 'White', c: [209, 178, 161], lg: [159, 0], v: 12 },
            { n: 'light_gray_terracotta', l: 'Light Gray', c: [135, 107, 98], lg: [159, 8], v: 12 },
            { n: 'gray_terracotta', l: 'Gray', c: [57, 42, 35], lg: [159, 7], v: 12 },
            { n: 'black_terracotta', l: 'Black', c: [37, 22, 16], lg: [159, 15], v: 12 },
            { n: 'brown_terracotta', l: 'Brown', c: [77, 51, 35], lg: [159, 12], v: 12 },
            { n: 'red_terracotta', l: 'Red', c: [143, 61, 46], lg: [159, 14], v: 12 },
            { n: 'orange_terracotta', l: 'Orange', c: [161, 83, 37], lg: [159, 1], v: 12 },
            { n: 'yellow_terracotta', l: 'Yellow', c: [186, 133, 35], lg: [159, 4], v: 12 },
            { n: 'lime_terracotta', l: 'Lime', c: [103, 117, 52], lg: [159, 5], v: 12 },
            { n: 'green_terracotta', l: 'Green', c: [76, 83, 42], lg: [159, 13], v: 12 },
            { n: 'cyan_terracotta', l: 'Cyan', c: [86, 91, 91], lg: [159, 9], v: 12 },
            { n: 'light_blue_terracotta', l: 'Light Blue', c: [113, 108, 137], lg: [159, 3], v: 12 },
            { n: 'blue_terracotta', l: 'Blue', c: [74, 59, 91], lg: [159, 11], v: 12 },
            { n: 'purple_terracotta', l: 'Purple', c: [118, 70, 86], lg: [159, 10], v: 12 },
            { n: 'magenta_terracotta', l: 'Magenta', c: [149, 88, 108], lg: [159, 2], v: 12 },
            { n: 'pink_terracotta', l: 'Pink', c: [161, 78, 78], lg: [159, 6], v: 12 }
        ]),

        F('wood', 'Wood', 'Planks and stripped logs. Warm mid-tones for skin and hair.', [
            { n: 'oak_planks', l: 'Oak Planks', c: [162, 130, 78], lg: [5, 0], v: 12 },
            { n: 'spruce_planks', l: 'Spruce Planks', c: [114, 84, 48], lg: [5, 1], v: 12 },
            { n: 'birch_planks', l: 'Birch Planks', c: [192, 175, 121], lg: [5, 2], v: 12 },
            { n: 'jungle_planks', l: 'Jungle Planks', c: [160, 115, 80], lg: [5, 3], v: 12 },
            { n: 'acacia_planks', l: 'Acacia Planks', c: [168, 90, 50], lg: [5, 4], v: 12 },
            { n: 'dark_oak_planks', l: 'Dark Oak Planks', c: [66, 43, 20], lg: [5, 5], v: 12 },
            { n: 'crimson_planks', l: 'Crimson Planks', c: [101, 48, 70], v: 16 },
            { n: 'warped_planks', l: 'Warped Planks', c: [43, 104, 99], v: 16 },
            { n: 'mangrove_planks', l: 'Mangrove Planks', c: [117, 54, 48], v: 19 },
            { n: 'bamboo_planks', l: 'Bamboo Planks', c: [193, 155, 73], v: 20 },
            { n: 'cherry_planks', l: 'Cherry Planks', c: [226, 177, 171], v: 20 },
            { n: 'stripped_oak_log', l: 'Stripped Oak', c: [177, 144, 86], v: 13 },
            { n: 'stripped_spruce_log', l: 'Stripped Spruce', c: [116, 88, 53], v: 13 },
            { n: 'stripped_birch_log', l: 'Stripped Birch', c: [196, 175, 120], v: 13 },
            { n: 'stripped_acacia_log', l: 'Stripped Acacia', c: [176, 92, 58], v: 13 },
            { n: 'stripped_dark_oak_log', l: 'Stripped Dark Oak', c: [82, 62, 35], v: 13 },
            { n: 'stripped_crimson_stem', l: 'Stripped Crimson', c: [132, 68, 90], v: 16 },
            { n: 'stripped_warped_stem', l: 'Stripped Warped', c: [57, 135, 131], v: 16 },
            { n: 'stripped_cherry_log', l: 'Stripped Cherry', c: [213, 129, 119], v: 20 }
        ]),

        F('stone', 'Stone', 'Greys from near-white to near-black. The backbone of shading.', [
            { n: 'calcite', l: 'Calcite', c: [223, 224, 220], v: 17 },
            { n: 'diorite', l: 'Diorite', c: [189, 189, 189], lg: [1, 3], v: 12 },
            { n: 'polished_diorite', l: 'Polished Diorite', c: [193, 194, 195], lg: [1, 4], v: 12 },
            { n: 'smooth_stone', l: 'Smooth Stone', c: [158, 158, 158], lg: [43, 8], v: 12 },
            { n: 'andesite', l: 'Andesite', c: [136, 136, 136], lg: [1, 5], v: 12 },
            { n: 'polished_andesite', l: 'Polished Andesite', c: [132, 135, 132], lg: [1, 6], v: 12 },
            { n: 'cobblestone', l: 'Cobblestone', c: [127, 127, 127], lg: [4, 0], v: 12 },
            { n: 'stone', l: 'Stone', c: [125, 125, 125], lg: [1, 0], v: 12 },
            { n: 'stone_bricks', l: 'Stone Bricks', c: [122, 122, 122], lg: [98, 0], v: 12 },
            { n: 'tuff', l: 'Tuff', c: [108, 109, 102], v: 17 },
            { n: 'deepslate', l: 'Deepslate', c: [80, 80, 84], v: 17 },
            { n: 'cobbled_deepslate', l: 'Cobbled Deepslate', c: [77, 77, 80], v: 17 },
            { n: 'polished_deepslate', l: 'Polished Deepslate', c: [72, 72, 76], v: 17 },
            { n: 'deepslate_bricks', l: 'Deepslate Bricks', c: [71, 71, 74], v: 17 },
            { n: 'basalt', l: 'Basalt', c: [80, 79, 86], v: 16 },
            { n: 'smooth_basalt', l: 'Smooth Basalt', c: [72, 72, 78], v: 17 },
            { n: 'polished_blackstone', l: 'Polished Blackstone', c: [53, 48, 55], v: 16 },
            { n: 'blackstone', l: 'Blackstone', c: [42, 35, 40], v: 16 },
            { n: 'granite', l: 'Granite', c: [149, 103, 85], lg: [1, 1], v: 12 },
            { n: 'polished_granite', l: 'Polished Granite', c: [154, 107, 89], lg: [1, 2], v: 12 },
            { n: 'dripstone_block', l: 'Dripstone', c: [134, 107, 92], v: 17 },
            { n: 'bricks', l: 'Bricks', c: [150, 97, 83], lg: [45, 0], v: 12 },
            { n: 'mud_bricks', l: 'Mud Bricks', c: [137, 113, 89], v: 19 },
            { n: 'sandstone', l: 'Sandstone', c: [216, 203, 155], lg: [24, 0], v: 12 },
            { n: 'red_sandstone', l: 'Red Sandstone', c: [186, 99, 29], lg: [179, 0], v: 12 },
            { n: 'quartz_block', l: 'Quartz', c: [236, 231, 224], lg: [155, 0], v: 12 },
            { n: 'smooth_quartz', l: 'Smooth Quartz', c: [235, 229, 222], v: 13 },
            { n: 'purpur_block', l: 'Purpur', c: [169, 125, 169], lg: [201, 0], v: 12 },
            { n: 'end_stone', l: 'End Stone', c: [221, 223, 165], lg: [121, 0], v: 12 },
            { n: 'obsidian', l: 'Obsidian', c: [15, 10, 24], lg: [49, 0], v: 12 },
            { n: 'crying_obsidian', l: 'Crying Obsidian', c: [32, 10, 60], v: 16 }
        ]),

        F('nature', 'Natural', 'Dirt, sand, ice and plant blocks for organic colour.', [
            { n: 'snow_block', l: 'Snow', c: [249, 254, 254], lg: [80, 0], v: 12 },
            { n: 'bone_block', l: 'Bone Block', c: [229, 225, 204], lg: [216, 0], v: 12 },
            { n: 'sand', l: 'Sand', c: [219, 207, 163], lg: [12, 0], v: 12, g: 1 },
            { n: 'clay', l: 'Clay', c: [160, 166, 179], lg: [82, 0], v: 12 },
            { n: 'gravel', l: 'Gravel', c: [131, 127, 126], lg: [13, 0], v: 12, g: 1 },
            { n: 'dirt', l: 'Dirt', c: [134, 96, 67], lg: [3, 0], v: 12 },
            { n: 'coarse_dirt', l: 'Coarse Dirt', c: [119, 85, 59], lg: [3, 1], v: 12 },
            { n: 'podzol', l: 'Podzol', c: [91, 63, 26], lg: [3, 2], v: 12 },
            { n: 'red_sand', l: 'Red Sand', c: [190, 102, 33], lg: [12, 1], v: 12, g: 1 },
            { n: 'moss_block', l: 'Moss', c: [89, 109, 45], v: 17 },
            { n: 'mycelium', l: 'Mycelium', c: [111, 98, 100], lg: [110, 0], v: 12 },
            { n: 'soul_sand', l: 'Soul Sand', c: [81, 62, 50], lg: [88, 0], v: 12 },
            { n: 'packed_ice', l: 'Packed Ice', c: [141, 180, 250], lg: [174, 0], v: 12 },
            { n: 'blue_ice', l: 'Blue Ice', c: [116, 167, 253], v: 13 },
            { n: 'mushroom_stem', l: 'Mushroom Stem', c: [203, 196, 185], lg: [99, 15], v: 12 },
            { n: 'brown_mushroom_block', l: 'Brown Mushroom', c: [149, 113, 86], lg: [99, 14], v: 12 },
            { n: 'red_mushroom_block', l: 'Red Mushroom', c: [201, 52, 48], lg: [100, 14], v: 12 }
        ]),

        F('nether', 'Nether & Ore', 'Deep reds, metals and gemstone blocks. Strong accents.', [
            { n: 'netherrack', l: 'Netherrack', c: [97, 38, 38], lg: [87, 0], v: 12 },
            { n: 'nether_bricks', l: 'Nether Bricks', c: [44, 22, 26], lg: [112, 0], v: 12 },
            { n: 'red_nether_bricks', l: 'Red Nether Bricks', c: [69, 7, 9], lg: [215, 0], v: 12 },
            { n: 'nether_wart_block', l: 'Nether Wart Block', c: [114, 6, 6], lg: [214, 0], v: 12 },
            { n: 'warped_wart_block', l: 'Warped Wart Block', c: [22, 119, 110], v: 16 },
            { n: 'shroomlight', l: 'Shroomlight', c: [240, 146, 70], v: 16 },
            { n: 'magma_block', l: 'Magma', c: [142, 63, 31], lg: [213, 0], v: 12 },
            { n: 'glowstone', l: 'Glowstone', c: [171, 131, 84], lg: [89, 0], v: 12 },
            { n: 'sea_lantern', l: 'Sea Lantern', c: [172, 199, 190], lg: [169, 0], v: 12 },
            { n: 'prismarine', l: 'Prismarine', c: [99, 156, 151], lg: [168, 0], v: 12 },
            { n: 'prismarine_bricks', l: 'Prismarine Bricks', c: [99, 171, 158], lg: [168, 1], v: 12 },
            { n: 'dark_prismarine', l: 'Dark Prismarine', c: [51, 91, 75], lg: [168, 2], v: 12 },
            { n: 'iron_block', l: 'Iron Block', c: [220, 220, 220], lg: [42, 0], v: 12 },
            { n: 'gold_block', l: 'Gold Block', c: [249, 236, 78], lg: [41, 0], v: 12 },
            { n: 'diamond_block', l: 'Diamond Block', c: [98, 237, 228], lg: [57, 0], v: 12 },
            { n: 'emerald_block', l: 'Emerald Block', c: [42, 203, 87], lg: [133, 0], v: 12 },
            { n: 'lapis_block', l: 'Lapis Block', c: [30, 67, 140], lg: [22, 0], v: 12 },
            { n: 'redstone_block', l: 'Redstone Block', c: [175, 24, 5], lg: [152, 0], v: 12 },
            { n: 'coal_block', l: 'Coal Block', c: [16, 15, 15], lg: [173, 0], v: 12 },
            { n: 'netherite_block', l: 'Netherite Block', c: [66, 60, 63], v: 16 },
            { n: 'amethyst_block', l: 'Amethyst', c: [134, 97, 188], v: 17 },
            { n: 'copper_block', l: 'Copper', c: [192, 107, 79], v: 17 },
            { n: 'exposed_copper', l: 'Exposed Copper', c: [161, 125, 103], v: 17 },
            { n: 'weathered_copper', l: 'Weathered Copper', c: [108, 153, 120], v: 17 },
            { n: 'oxidized_copper', l: 'Oxidized Copper', c: [82, 162, 132], v: 17 }
        ]),

        F('glass', 'Stained Glass', 'See-through. Only useful for deliberate effects.', [
            { n: 'white_stained_glass', l: 'White', c: [255, 255, 255], lg: [95, 0], v: 12, t: 1 },
            { n: 'light_gray_stained_glass', l: 'Light Gray', c: [153, 153, 153], lg: [95, 8], v: 12, t: 1 },
            { n: 'gray_stained_glass', l: 'Gray', c: [76, 76, 76], lg: [95, 7], v: 12, t: 1 },
            { n: 'black_stained_glass', l: 'Black', c: [25, 25, 25], lg: [95, 15], v: 12, t: 1 },
            { n: 'brown_stained_glass', l: 'Brown', c: [102, 76, 51], lg: [95, 12], v: 12, t: 1 },
            { n: 'red_stained_glass', l: 'Red', c: [153, 51, 51], lg: [95, 14], v: 12, t: 1 },
            { n: 'orange_stained_glass', l: 'Orange', c: [216, 127, 51], lg: [95, 1], v: 12, t: 1 },
            { n: 'yellow_stained_glass', l: 'Yellow', c: [229, 229, 51], lg: [95, 4], v: 12, t: 1 },
            { n: 'lime_stained_glass', l: 'Lime', c: [127, 204, 25], lg: [95, 5], v: 12, t: 1 },
            { n: 'green_stained_glass', l: 'Green', c: [102, 127, 51], lg: [95, 13], v: 12, t: 1 },
            { n: 'cyan_stained_glass', l: 'Cyan', c: [76, 127, 153], lg: [95, 9], v: 12, t: 1 },
            { n: 'light_blue_stained_glass', l: 'Light Blue', c: [102, 153, 216], lg: [95, 3], v: 12, t: 1 },
            { n: 'blue_stained_glass', l: 'Blue', c: [51, 76, 178], lg: [95, 11], v: 12, t: 1 },
            { n: 'purple_stained_glass', l: 'Purple', c: [127, 63, 178], lg: [95, 10], v: 12, t: 1 },
            { n: 'magenta_stained_glass', l: 'Magenta', c: [178, 76, 216], lg: [95, 2], v: 12, t: 1 },
            { n: 'pink_stained_glass', l: 'Pink', c: [242, 127, 165], lg: [95, 6], v: 12, t: 1 }
        ])
    ];

    // Flat lookup by block name.
    const BY_NAME = {};
    FAMILIES.forEach(fam => fam.blocks.forEach(b => {
        b.family = fam.id;
        BY_NAME[b.n] = b;
    }));

    /* Presets: family ids, or explicit block name lists. */
    const PRESETS = {
        balanced: { label: 'Balanced', families: ['concrete', 'wool', 'terracotta', 'stone'] },
        vibrant: { label: 'Vibrant', families: ['concrete'] },
        soft: { label: 'Soft', families: ['terracotta', 'wool'] },
        natural: { label: 'Natural', families: ['wood', 'stone', 'nature'] },
        greyscale: {
            label: 'Greyscale',
            blocks: ['white_concrete', 'calcite', 'diorite', 'smooth_stone', 'andesite',
                'light_gray_concrete', 'stone', 'cobblestone', 'gray_concrete', 'deepslate',
                'polished_deepslate', 'blackstone', 'black_concrete', 'coal_block', 'obsidian']
        },
        everything: { label: 'Everything', families: ['concrete', 'powder', 'wool', 'terracotta', 'wood', 'stone', 'nature', 'nether'] }
    };

    const MC_VERSIONS = [
        { v: 12, label: '1.12.2', data: 1343 },
        { v: 16, label: '1.16.5', data: 2586 },
        { v: 17, label: '1.17.1', data: 2730 },
        { v: 19, label: '1.19.4', data: 3337 },
        { v: 20, label: '1.20.6', data: 3839 },
        { v: 21, label: '1.21.4', data: 4189 }
    ];

    /* ── colour rows ──────────────────────────────────────────────────
     * Grouping blocks by material means "white" is scattered across five
     * different families. Grouping by colour instead puts every block that
     * could stand in for a given shade on one row, so you can see at a glance
     * which ones are near-duplicates and drop the ones you don't want.
     *
     * Needs ColorMatch, so this is called at runtime rather than on load. */
    /* Hue sectors are taken from HSV, not Lab. Lab is the right space for
     * deciding which blocks look alike, but its hue angle puts blue and
     * purple within three degrees of each other, which makes for nonsense
     * row labels. HSV matches the names people actually use. */
    const HUE_SECTORS = [
        { max: 20, name: 'Red' },
        { max: 45, name: 'Orange' },
        { max: 70, name: 'Yellow' },
        { max: 105, name: 'Lime' },
        { max: 160, name: 'Green' },
        { max: 200, name: 'Teal' },
        { max: 250, name: 'Blue' },
        { max: 290, name: 'Violet' },
        { max: 345, name: 'Magenta' },
        { max: 361, name: 'Red' }
    ];

    const NEUTRALS = [
        { min: 84, name: 'White' },
        { min: 66, name: 'Light grey' },
        { min: 46, name: 'Grey' },
        { min: -1, name: 'Dark grey' }
    ];

    // Below this, hue is meaningless — black concrete reads as faintly blue
    // and black terracotta as faintly red, which would file them under those
    // colours where nobody would ever look for them.
    const BLACK_L = 22;

    const BANDS = [
        { min: 66, prefix: 'Light ' },
        { min: 48, prefix: '' },
        { min: 30, prefix: 'Dark ' },
        { min: -1, prefix: 'Deep ' }
    ];

    function hsv(r, g, b) {
        r /= 255; g /= 255; b /= 255;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
        let h = 0;
        if (d > 0) {
            if (mx === r) h = 60 * (((g - b) / d) % 6);
            else if (mx === g) h = 60 * ((b - r) / d + 2);
            else h = 60 * ((r - g) / d + 4);
        }
        if (h < 0) h += 360;
        return [h, mx === 0 ? 0 : d / mx, mx];
    }

    function rowKeyFor(rgb, lab) {
        const c = hsv(rgb[0], rgb[1], rgb[2]);
        const L = lab[0];
        if (L < BLACK_L) return { key: 'nk', name: 'Black', sort: [0, NEUTRALS.length] };
        if (c[1] < 0.12) {
            for (let i = 0; i < NEUTRALS.length; i++) {
                if (L >= NEUTRALS[i].min) {
                    return { key: 'n' + i, name: NEUTRALS[i].name, sort: [0, i] };
                }
            }
        }
        let si = HUE_SECTORS.length - 1;
        for (let i = 0; i < HUE_SECTORS.length; i++) {
            if (c[0] < HUE_SECTORS[i].max) { si = i; break; }
        }
        const sector = HUE_SECTORS[si].name;
        let bi = BANDS.length - 1;
        for (let i = 0; i < BANDS.length; i++) {
            if (L >= BANDS[i].min) { bi = i; break; }
        }
        // Dark orange is brown and dark yellow is olive to everyone who has
        // ever described a block, so the labels should say so.
        let name;
        if (sector === 'Orange' && bi === 2) name = 'Brown';
        else if (sector === 'Orange' && bi === 3) name = 'Dark brown';
        else if (sector === 'Yellow' && bi === 2) name = 'Olive';
        else if (sector === 'Yellow' && bi === 3) name = 'Dark olive';
        else name = BANDS[bi].prefix + (BANDS[bi].prefix ? sector.toLowerCase() : sector);
        // The wrap-around red sector sorts with the first one.
        const order = si === HUE_SECTORS.length - 1 ? 0 : si;
        return { key: 's' + order + 'b' + bi, name, sort: [1 + order, bi] };
    }

    function colourRows(blocks) {
        const rows = new Map();
        for (const b of blocks) {
            const lab = ColorMatch.rgbToLab(b.c[0], b.c[1], b.c[2]);
            const r = rowKeyFor(b.c, lab);
            if (!rows.has(r.key)) {
                rows.set(r.key, { id: r.key, name: r.name, sort: r.sort, blocks: [], _lab: [] });
            }
            rows.get(r.key).blocks.push(b);
            rows.get(r.key)._lab.push(lab);
        }
        const out = [...rows.values()];
        for (const row of out) {
            const n = row.blocks.length;
            const avg = [0, 0, 0];
            for (const b of row.blocks) { avg[0] += b.c[0]; avg[1] += b.c[1]; avg[2] += b.c[2]; }
            row.swatch = avg.map(v => Math.round(v / n));
            const centre = [0, 0, 0];
            for (const l of row._lab) { centre[0] += l[0]; centre[1] += l[1]; centre[2] += l[2]; }
            centre[0] /= n; centre[1] /= n; centre[2] /= n;
            // Most typical block first, so "just one" picks something sensible.
            row.blocks.sort((p, q) =>
                ColorMatch.deltaE94(centre, ColorMatch.rgbToLab(p.c[0], p.c[1], p.c[2])) -
                ColorMatch.deltaE94(centre, ColorMatch.rgbToLab(q.c[0], q.c[1], q.c[2])));
            row.best = row.blocks[0];
            delete row._lab;
        }
        out.sort((a, b) => a.sort[0] - b.sort[0] || a.sort[1] - b.sort[1]);
        return out;
    }

    root.Blocks = { FAMILIES, BY_NAME, PRESETS, MC_VERSIONS, colourRows };
})(typeof globalThis !== 'undefined' ? globalThis : this);
