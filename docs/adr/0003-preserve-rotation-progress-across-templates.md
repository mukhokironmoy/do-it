# Preserve rotation progress across templates and out-of-order completions

Each list maps to at most one category, so horizontal progress belongs to that category even when templates select or order lists differently. Preserve the original automatic allocation order separately from display order so the earliest unfinished assignment determines the next starting list even after out-of-order completion, manual rearrangement or same-day Undo. Within a Daily List, retain completion by cycle so finishing a later task leaves earlier work pending without repeating completed work in that cycle.
