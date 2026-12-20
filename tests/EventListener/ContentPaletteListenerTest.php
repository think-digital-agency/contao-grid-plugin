<?php

declare(strict_types=1);

namespace ThinkDigital\ContaoGridPlugin\Tests\EventListener;

use PHPUnit\Framework\TestCase;
use Symfony\Contracts\Service\ResetInterface;
use ThinkDigital\ContaoGridPlugin\Backend\BackendIcons;
use ThinkDigital\ContaoGridPlugin\EventListener\ContentPaletteListener;
use ThinkDigital\ContaoGridPlugin\Grid\GridClasses;
use ThinkDigital\ContaoGridPlugin\Grid\GridLayout;

final class ContentPaletteListenerTest extends TestCase
{
    protected function setUp(): void
    {
        $GLOBALS['TL_WRAPPERS'] = ['start' => ['dma_simplegrid_wrapper_start'], 'stop' => ['dma_simplegrid_wrapper_stop'], 'separator' => []];
        $GLOBALS['TL_LANG']['tl_content']['grid_info'] = ['Grid', 'Grid-Klassen dieses Elements'];
        $GLOBALS['TL_LANG']['MSC']['tdg_grid'] = [
            'list' => 'Liste',
            'grid' => 'Grid',
            'toolbar' => 'Ansicht der Elementliste',
            'hiddenFrom' => 'ausgeblendet ab %s',
            'bp' => ['xs' => 'alle Größen', 'sm' => 'ab 576 px', 'md' => 'ab 768 px', 'lg' => 'ab 992 px', 'xl' => 'ab 1200 px'],
        ];
    }

    protected function tearDown(): void
    {
        unset($GLOBALS['TL_WRAPPERS'], $GLOBALS['TL_LANG'], $GLOBALS['TL_DCA']);
    }

    public function testMarkerIsAlwaysRendered(): void
    {
        $html = $this->listener()->gridInfoButton(['id' => 1, 'type' => 'text']);

        $this->assertStringContainsString('class="tdg-marker"', $html);
        $this->assertStringContainsString(' hidden ', $html);
        $this->assertStringContainsString('data-tdg="{&quot;w&quot;:0,&quot;bp&quot;:{&quot;xs&quot;:[12,0,0]', $html);
        $this->assertStringNotContainsString('tl_gray', $html);
    }

    public function testMarkerAndHintForGridElement(): void
    {
        $html = $this->listener()->gridInfoButton([
            'id' => 2,
            'type' => 'text',
            'dma_simplegrid_columnsettings' => serialize([['xs' => '', 'sm' => '', 'md' => '6', 'lg' => '', 'xl' => '']]),
        ]);

        $this->assertStringContainsString('&quot;md&quot;:[6,0,0]', $html);
        $this->assertStringContainsString('tl_gray', $html);
        $this->assertStringContainsString('>col-md-6</span>', $html);
    }

    public function testMarkerJsonDecodesToLayout(): void
    {
        $html = $this->listener()->gridInfoButton(['id' => 3, 'type' => 'dma_simplegrid_wrapper_start']);

        $this->assertSame(1, preg_match('/data-tdg="([^"]+)"/', $html, $m));
        $data = json_decode(html_entity_decode($m[1], ENT_QUOTES), true, 512, JSON_THROW_ON_ERROR);
        $this->assertSame(1, $data['w']);
        $this->assertSame([12, 0, 0], $data['bp']['xl']);
    }

    public function testI18nOnlyOnFirstMarkerUntilReset(): void
    {
        $listener = $this->listener();
        $this->assertInstanceOf(ResetInterface::class, $listener);

        $first = $listener->gridInfoButton(['id' => 1, 'type' => 'text']);
        $second = $listener->gridInfoButton(['id' => 2, 'type' => 'text']);

        $this->assertStringContainsString('data-tdg-i18n="', $first);
        $this->assertStringContainsString('ausgeblendet ab %s', html_entity_decode($first, ENT_QUOTES));
        $this->assertStringNotContainsString('data-tdg-i18n', $second);

        $listener->reset();
        $this->assertStringContainsString('data-tdg-i18n="', $listener->gridInfoButton(['id' => 3, 'type' => 'text']));
    }

    public function testDcaOperationIsPrimary(): void
    {
        $GLOBALS['TL_DCA']['tl_content'] = ['list' => ['operations' => []], 'fields' => [], 'palettes' => []];

        include __DIR__.'/../../contao/dca/tl_content.php';

        $this->assertTrue($GLOBALS['TL_DCA']['tl_content']['list']['operations']['grid_info']['primary']);
    }

    public function testInvalidUtf8InTranslationsDoesNotBreakTheList(): void
    {
        $GLOBALS['TL_LANG']['MSC']['tdg_grid']['list'] = "Lis\xC3te";

        $html = $this->listener()->gridInfoButton(['id' => 1, 'type' => 'text']);

        $this->assertStringContainsString('class="tdg-marker"', $html);
        $this->assertSame(1, preg_match('/data-tdg-i18n="([^"]+)"/', $html, $m));
        $this->assertIsArray(json_decode(html_entity_decode($m[1], ENT_QUOTES, 'UTF-8'), true, 512, JSON_THROW_ON_ERROR));
    }

    public function testTranslationWithEntitiesSurvivesTheAttribute(): void
    {
        $GLOBALS['TL_LANG']['MSC']['tdg_grid']['grid'] = 'Raster &quot;neu&quot; & "mehr"';

        $html = $this->listener()->gridInfoButton(['id' => 1, 'type' => 'text']);

        // What the browser hands to JSON.parse: the attribute value, decoded once.
        $this->assertSame(1, preg_match('/data-tdg-i18n="([^"]+)"/', $html, $m));
        $i18n = json_decode(html_entity_decode($m[1], ENT_QUOTES | ENT_HTML5, 'UTF-8'), true, 512, JSON_THROW_ON_ERROR);
        $this->assertSame('Raster &quot;neu&quot; & "mehr"', $i18n['grid']);
    }

    public function testToolbarIconsRideOnTheI18nPayload(): void
    {
        $icons = new class() extends BackendIcons {
            public function html(string $name): string
            {
                return '<img src="'.$name.'">';
            }
        };
        $html = (new ContentPaletteListener(new GridClasses(), new GridLayout(), $icons))->gridInfoButton(['id' => 1, 'type' => 'text']);

        $this->assertSame(1, preg_match('/data-tdg-i18n="([^"]+)"/', $html, $m));
        $i18n = json_decode(html_entity_decode($m[1], ENT_QUOTES | ENT_HTML5, 'UTF-8'), true, 512, JSON_THROW_ON_ERROR);
        $this->assertSame(['list' => '<img src="3rw.svg">', 'grid' => '<img src="3cl.svg">'], $i18n['icons']);
    }

    private function listener(): ContentPaletteListener
    {
        return new ContentPaletteListener(new GridClasses(), new GridLayout());
    }
}
