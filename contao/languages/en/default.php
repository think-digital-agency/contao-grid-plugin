<?php

declare(strict_types=1);

$GLOBALS['TL_LANG']['CTE']['grid'] = 'Grid';
// The wrappers sit in Design+'s category (since 1.0.0); without the theme the
// key would show raw. Design+ sets its own label, loaded after this one.
$GLOBALS['TL_LANG']['CTE']['designplusPlugins'] ??= 'Grid';
$GLOBALS['TL_LANG']['CTE']['dma_simplegrid_wrapper_start'] = ['Grid: wrapper start', 'Opens a grid wrapper (row).'];
$GLOBALS['TL_LANG']['CTE']['dma_simplegrid_wrapper_stop'] = ['Grid: wrapper stop', 'Closes the grid wrapper.'];

$GLOBALS['TL_LANG']['MSC']['dma_simplegrid_hidden'] = 'Hidden';
$GLOBALS['TL_LANG']['MSC']['dma_simplegrid_reset'] = 'reset';

// Back-end grid view of the element list (grid-view.js).
$GLOBALS['TL_LANG']['MSC']['tdg_grid'] = [
    'list' => 'List',
    'grid' => 'Grid',
    'toolbar' => 'Element list view',
    'hidden' => 'hidden',
    'hiddenFrom' => 'hidden from %s',
    'hiddenUntil' => 'hidden up to %s',
    'hiddenRange' => 'hidden %s–%s',
    'hiddenOne' => '1 element hidden at %s – visible at another breakpoint or in the list',
    'hiddenMany' => '%d elements hidden at %s – visible at another breakpoint or in the list',
    'overflow' => 'over 12',
    'bp' => ['xs' => 'all sizes', 'sm' => 'from 576 px', 'md' => 'from 768 px', 'lg' => 'from 992 px', 'xl' => 'from 1200 px'],
];
