<?php

declare(strict_types=1);

namespace ThinkDigital\ContaoGridPlugin\EventListener;

use Contao\CoreBundle\DependencyInjection\Attribute\AsCallback;
use Symfony\Component\HttpFoundation\RequestStack;

/**
 * Loads the grid view assets (toggle, layout) for the tl_content list view —
 * not for edit forms, which have their own widget assets (docs/DECISIONS.md
 * ADR-009). `act=paste` is the list shown while the clipboard is active.
 */
class ListViewAssetsListener
{
    private const LIST_ACTIONS = ['', 'select', 'paste'];

    public function __construct(private readonly RequestStack $requestStack)
    {
    }

    #[AsCallback(table: 'tl_content', target: 'config.onload')]
    public function registerAssets(): void
    {
        $request = $this->requestStack->getCurrentRequest();

        if (null === $request || !\in_array((string) $request->query->get('act', ''), self::LIST_ACTIONS, true)) {
            return;
        }

        $GLOBALS['TL_CSS']['contao-grid-plugin-view'] = 'bundles/contaogridplugin/backend/grid-view.css|static';
        $GLOBALS['TL_JAVASCRIPT']['contao-grid-plugin-view'] = 'bundles/contaogridplugin/backend/grid-view.js|static';
    }
}
