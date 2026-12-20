<?php

declare(strict_types=1);

namespace ThinkDigital\ContaoGridPlugin\Backend;

use Contao\Image;

/**
 * Contao's own back-end icons as HTML (light and dark variant), so the grid
 * view's toolbar looks like the rest of the back end. A service of its own so
 * the list listener stays testable without a booted framework.
 */
class BackendIcons
{
    public function html(string $name): string
    {
        return Image::getHtml($name);
    }
}
