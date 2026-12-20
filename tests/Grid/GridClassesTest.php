<?php

declare(strict_types=1);

namespace ThinkDigital\ContaoGridPlugin\Tests\Grid;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use ThinkDigital\ContaoGridPlugin\Grid\GridClasses;

final class GridClassesTest extends TestCase
{
    /**
     * @return iterable<string, array{array<string, string>, string}>
     */
    public static function hideCases(): iterable
    {
        // Bootstrap 4 has no d-xs-none: "hidden" on xs is plain d-none.
        yield 'xs' => [['xs' => 'hide'], 'd-none'];
        yield 'md' => [['xs' => '12', 'md' => 'hide'], 'col-12 d-md-none'];
        yield 'xl' => [['lg' => '6', 'xl' => 'hide'], 'col-lg-6 d-xl-none'];
    }

    /**
     * @param array<string, string> $columns
     */
    #[DataProvider('hideCases')]
    public function testHideEmitsBootstrapDisplayClasses(array $columns, string $expected): void
    {
        $row = ['dma_simplegrid_columnsettings' => serialize([$columns + ['xs' => '', 'sm' => '', 'md' => '', 'lg' => '', 'xl' => '']])];

        self::assertSame($expected, (new GridClasses())->forRow($row));
    }
}
