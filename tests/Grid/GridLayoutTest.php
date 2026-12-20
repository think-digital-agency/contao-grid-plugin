<?php

declare(strict_types=1);

namespace ThinkDigital\ContaoGridPlugin\Tests\Grid;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use ThinkDigital\ContaoGridPlugin\Grid\GridLayout;

final class GridLayoutTest extends TestCase
{
    private const FULL = ['xs' => [12, 0, 0], 'sm' => [12, 0, 0], 'md' => [12, 0, 0], 'lg' => [12, 0, 0], 'xl' => [12, 0, 0]];

    protected function setUp(): void
    {
        $GLOBALS['TL_WRAPPERS'] = [
            'start' => ['dma_simplegrid_wrapper_start', 'accordionStart'],
            'stop' => ['dma_simplegrid_wrapper_stop', 'accordionStop'],
            'separator' => [],
        ];
    }

    protected function tearDown(): void
    {
        unset($GLOBALS['TL_WRAPPERS']);
    }

    /**
     * @return iterable<string, array{array<string, mixed>, array<string, list<int>>, bool|null}>
     */
    public static function fixtureCases(): iterable
    {
        $cases = json_decode((string) file_get_contents(__DIR__.'/../Fixtures/layout-cases.json'), true, 512, JSON_THROW_ON_ERROR);

        foreach ($cases as $case) {
            yield $case['name'] => [self::toDbRow($case['row']), $case['expect'], $case['wrapper'] ?? null];
        }
    }

    /**
     * @param array<string, mixed>       $row
     * @param array<string, list<int>> $expect
     */
    #[DataProvider('fixtureCases')]
    public function testFixtureCase(array $row, array $expect, bool|null $wrapper): void
    {
        $layout = new GridLayout();
        $marker = $layout->toMarker($layout->forRow($row));

        $this->assertSame($expect, $marker['bp']);

        if (null !== $wrapper) {
            $this->assertSame($wrapper ? 1 : 0, $marker['w']);
            $this->assertSame($wrapper, $layout->forRow($row)['wrapper']);
        }
    }

    public function testMalformedSettingsFallBackToFullWidth(): void
    {
        $layout = new GridLayout();

        foreach (['garbage', serialize([['md' => '6'], ['md' => '3']]), null, '0', serialize('x'), 'a:1:{i:0;s:1:"x";}'] as $value) {
            $marker = $layout->toMarker($layout->forRow([
                'type' => 'text',
                'dma_simplegrid_columnsettings' => $value,
                'dma_simplegrid_offsetsettings' => $value,
                'cssID' => $value,
            ]));

            $this->assertSame(self::FULL, $marker['bp'], var_export($value, true));
        }
    }

    public function testCssFieldIgnoresInvalidTokens(): void
    {
        $layout = new GridLayout();
        $marker = $layout->toMarker($layout->forRow([
            'cssID' => serialize(['', "COL-MD-6\n col-md-13  col-md-0 col-md- offset-xl-12 col-sm-5"]),
        ]));

        $this->assertSame(
            ['xs' => [12, 0, 0], 'sm' => [5, 0, 0], 'md' => [5, 0, 0], 'lg' => [5, 0, 0], 'xl' => [5, 0, 0]],
            $marker['bp'],
        );
    }

    public function testSpanPlusOffsetIsNotClamped(): void
    {
        $layout = new GridLayout();
        $marker = $layout->toMarker($layout->forRow([
            'dma_simplegrid_columnsettings' => serialize([['xs' => '', 'sm' => '', 'md' => '8', 'lg' => '', 'xl' => '']]),
            'dma_simplegrid_offsetsettings' => serialize([['xs' => '', 'sm' => '', 'md' => '6', 'lg' => '', 'xl' => '']]),
        ]));

        $this->assertSame([8, 6, 0], $marker['bp']['md']);
        $this->assertSame([8, 6, 0], $marker['bp']['xl']);
    }

    public function testWithoutWrappersGlobalNothingIsWrapper(): void
    {
        unset($GLOBALS['TL_WRAPPERS']);

        $layout = new GridLayout();
        $result = $layout->forRow(['type' => 'dma_simplegrid_wrapper_start', 'cssID' => serialize(['', 'col-md-6'])]);

        $this->assertFalse($result['wrapper']);
        $this->assertSame(['span' => 6, 'offset' => 0, 'hidden' => false], $result['bp']['md']);
    }

    /**
     * Fixture values are plain arrays; the database stores them serialised.
     *
     * @param array<string, mixed> $row
     *
     * @return array<string, mixed>
     */
    private static function toDbRow(array $row): array
    {
        foreach (['dma_simplegrid_columnsettings', 'dma_simplegrid_offsetsettings', 'cssID'] as $key) {
            if (isset($row[$key])) {
                $row[$key] = serialize($row[$key]);
            }
        }

        return $row;
    }
}
