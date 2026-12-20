<?php

declare(strict_types=1);

$GLOBALS['TL_LANG']['CTE']['grid'] = 'Grid';
// The wrappers sit in Design+'s category (since 1.0.0); without the theme the
// key would show raw. Design+ sets its own label, loaded after this one.
$GLOBALS['TL_LANG']['CTE']['designplusPlugins'] ??= 'Grid';
$GLOBALS['TL_LANG']['CTE']['dma_simplegrid_wrapper_start'] = ['Grid: Wrapper Start', 'Öffnet einen Grid-Wrapper (Zeile).'];
$GLOBALS['TL_LANG']['CTE']['dma_simplegrid_wrapper_stop'] = ['Grid: Wrapper Stop', 'Schließt den Grid-Wrapper.'];

$GLOBALS['TL_LANG']['MSC']['dma_simplegrid_hidden'] = 'Versteckt';
$GLOBALS['TL_LANG']['MSC']['dma_simplegrid_reset'] = 'zurücksetzen';

// Back-end grid view of the element list (grid-view.js).
$GLOBALS['TL_LANG']['MSC']['tdg_grid'] = [
    'list' => 'Liste',
    'grid' => 'Grid',
    'toolbar' => 'Ansicht der Elementliste',
    'hidden' => 'ausgeblendet',
    'hiddenFrom' => 'ausgeblendet ab %s',
    'hiddenUntil' => 'ausgeblendet bis %s',
    'hiddenRange' => 'ausgeblendet %s–%s',
    'hiddenOne' => '1 Element bei %s ausgeblendet – sichtbar in einem anderen Breakpoint oder in der Liste',
    'hiddenMany' => '%d Elemente bei %s ausgeblendet – sichtbar in einem anderen Breakpoint oder in der Liste',
    'overflow' => 'über 12',
    'bp' => ['xs' => 'alle Größen', 'sm' => 'ab 576 px', 'md' => 'ab 768 px', 'lg' => 'ab 992 px', 'xl' => 'ab 1200 px'],
];
