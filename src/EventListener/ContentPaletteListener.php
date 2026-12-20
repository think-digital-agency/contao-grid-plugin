<?php

declare(strict_types=1);

namespace ThinkDigital\ContaoGridPlugin\EventListener;

use Contao\CoreBundle\DataContainer\PaletteManipulator;
use Contao\CoreBundle\DependencyInjection\Attribute\AsCallback;
use Contao\Database;
use Contao\DataContainer;
use Contao\Input;
use Contao\StringUtil;
use Symfony\Contracts\Service\ResetInterface;
use ThinkDigital\ContaoGridPlugin\Backend\BackendIcons;
use ThinkDigital\ContaoGridPlugin\Grid\GridClasses;
use ThinkDigital\ContaoGridPlugin\Grid\GridLayout;

/**
 * Injects the grid column / offset settings into every content-element palette
 * that has a `cssID` field, shows the resulting grid classes in the element
 * list, and auto-creates the matching wrapper stop element — the jobs the
 * predecessor grid solution's DcaCallbacks did, reduced to columns + offset
 * and the wrapper pair (CONTAO6_MIGRATION.md ADR-14).
 */
class ContentPaletteListener implements ResetInterface
{
    private const GRID_FIELDS = ['dma_simplegrid_columnsettings', 'dma_simplegrid_offsetsettings'];

    /** Palettes that never get the grid fields. */
    private const SKIP = ['module', 'dma_simplegrid_wrapper_start', 'dma_simplegrid_wrapper_stop'];

    /** The toolbar labels ride on the first marker of a request only. */
    private bool $i18nSent = false;

    public function __construct(
        private readonly GridClasses $gridClasses,
        private readonly GridLayout $gridLayout,
        private readonly ?BackendIcons $icons = null,
    ) {
    }

    public function reset(): void
    {
        $this->i18nSent = false;
    }

    #[AsCallback(table: 'tl_content', target: 'config.onload')]
    public function adjustPalettes(): void
    {
        $manipulator = PaletteManipulator::create()
            ->addLegend('grid_legend', 'expert_legend', PaletteManipulator::POSITION_AFTER)
            ->addField(self::GRID_FIELDS, 'grid_legend', PaletteManipulator::POSITION_APPEND)
        ;

        foreach ($GLOBALS['TL_DCA']['tl_content']['palettes'] as $key => $palette) {
            if (!\is_string($palette) || \in_array($key, self::SKIP, true) || !str_contains($palette, 'cssID')) {
                continue;
            }

            $manipulator->applyToPalette($key, 'tl_content');
        }
    }

    /**
     * Per element: an invisible layout marker for the back-end grid view
     * (grid-view.js, docs/DECISIONS.md ADR-009), always — plus the grey
     * grid-class hint when the element has grid classes. The operation is
     * registered as `primary` in the DCA file, otherwise Contao 5.5+/6 drops
     * this HTML (non-primary operations only render inside the ⋯ menu, and
     * there only when they contain a link or button).
     *
     * @param array<string, mixed> $row
     */
    /**
     * Toolbar labels plus Contao's layout icons for its list/grid buttons
     * (3rw = three rows, 3cl = three columns; both in Contao 5.3 and 6).
     *
     * @return array<string, mixed>
     */
    private function toolbarPayload(): array
    {
        $payload = (array) ($GLOBALS['TL_LANG']['MSC']['tdg_grid'] ?? []);

        if (null !== $this->icons) {
            $payload['icons'] = ['list' => $this->icons->html('3rw.svg'), 'grid' => $this->icons->html('3cl.svg')];
        }

        return $payload;
    }

    #[AsCallback(table: 'tl_content', target: 'list.operations.grid_info.button_callback')]
    public function gridInfoButton(array $row): string
    {
        $marker = json_encode($this->gridLayout->toMarker($this->gridLayout->forRow($row)), JSON_THROW_ON_ERROR);
        $i18n = '';

        if (!$this->i18nSent) {
            $this->i18nSent = true;
            // Plain htmlspecialchars (double encoding on): JSON.parse must get
            // back exactly what json_encode produced, even if a translation
            // contains an entity. Invalid UTF-8 in a language file must not
            // break the element list.
            $i18n = sprintf(
                ' data-tdg-i18n="%s"',
                htmlspecialchars(
                    json_encode($this->toolbarPayload(), JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE),
                    ENT_QUOTES | ENT_SUBSTITUTE,
                    'UTF-8',
                ),
            );
        }

        $html = sprintf('<span class="tdg-marker" hidden data-tdg="%s"%s></span>', StringUtil::specialchars($marker), $i18n);
        $classes = $this->gridClasses->forRow($row);

        if ('' === $classes) {
            return $html;
        }

        return $html.sprintf(
            '<span class="tl_gray" style="padding-right:6px;white-space:nowrap" title="%s">%s</span> ',
            StringUtil::specialchars($GLOBALS['TL_LANG']['tl_content']['grid_info'][1] ?? 'Grid'),
            StringUtil::specialchars($classes),
        );
    }

    #[AsCallback(table: 'tl_content', target: 'config.onsubmit')]
    public function createWrapperStop(DataContainer $dc): void
    {
        $record = $dc->activeRecord;

        if (!$record || 'auto' === Input::post('SUBMIT_TYPE') || 'dma_simplegrid_wrapper_start' !== $record->type) {
            return;
        }

        $db = Database::getInstance();
        $ptable = $record->ptable ?: 'tl_article';

        $next = $db
            ->prepare("SELECT type FROM tl_content WHERE pid = ? AND (ptable = ? OR ptable = ?) AND type = 'dma_simplegrid_wrapper_stop' AND sorting > ? ORDER BY sorting ASC LIMIT 1")
            ->execute($record->pid, $ptable, 'tl_article' === $ptable ? '' : $ptable, $record->sorting)
        ;

        if ($next->type) {
            return;
        }

        $db
            ->prepare('INSERT INTO tl_content %s')
            ->set([
                'pid' => $record->pid,
                'ptable' => $ptable,
                'type' => 'dma_simplegrid_wrapper_stop',
                'sorting' => $record->sorting + 1,
                'tstamp' => time(),
            ])
            ->execute()
        ;
    }
}
