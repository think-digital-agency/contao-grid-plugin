<?php

declare(strict_types=1);

namespace ThinkDigital\ContaoGridPlugin\Tests\EventListener;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\RequestStack;
use ThinkDigital\ContaoGridPlugin\EventListener\ListViewAssetsListener;

final class ListViewAssetsListenerTest extends TestCase
{
    protected function tearDown(): void
    {
        unset($GLOBALS['TL_CSS'], $GLOBALS['TL_JAVASCRIPT']);
    }

    /**
     * @return iterable<string, array{array<string, string>, bool}>
     */
    public static function requests(): iterable
    {
        yield 'list view' => [['do' => 'article', 'table' => 'tl_content', 'id' => '5'], true];
        yield 'select mode' => [['do' => 'article', 'table' => 'tl_content', 'act' => 'select'], true];
        yield 'edit form' => [['do' => 'article', 'table' => 'tl_content', 'act' => 'edit', 'id' => '7'], false];
        yield 'paste' => [['do' => 'article', 'table' => 'tl_content', 'act' => 'paste', 'mode' => 'copy'], true];
    }

    /**
     * @param array<string, string> $query
     */
    #[DataProvider('requests')]
    public function testRegistersAssetsOnlyForListViews(array $query, bool $expected): void
    {
        $stack = new RequestStack();
        $stack->push(new Request($query));

        (new ListViewAssetsListener($stack))->registerAssets();

        $this->assertSame($expected, isset($GLOBALS['TL_JAVASCRIPT']['contao-grid-plugin-view']));
        $this->assertSame($expected, isset($GLOBALS['TL_CSS']['contao-grid-plugin-view']));

        if ($expected) {
            $this->assertSame('bundles/contaogridplugin/backend/grid-view.js|static', $GLOBALS['TL_JAVASCRIPT']['contao-grid-plugin-view']);
            $this->assertSame('bundles/contaogridplugin/backend/grid-view.css|static', $GLOBALS['TL_CSS']['contao-grid-plugin-view']);
        }
    }

    public function testNoRequestDoesNothing(): void
    {
        (new ListViewAssetsListener(new RequestStack()))->registerAssets();

        $this->assertArrayNotHasKey('TL_JAVASCRIPT', $GLOBALS);
    }
}
