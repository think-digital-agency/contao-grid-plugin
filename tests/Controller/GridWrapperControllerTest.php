<?php

declare(strict_types=1);

namespace ThinkDigital\ContaoGridPlugin\Tests\Controller;

use Contao\ContentModel;
use Contao\CoreBundle\Routing\ScopeMatcher;
use Contao\CoreBundle\Twig\FragmentTemplate;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Symfony\Component\DependencyInjection\Container;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\RequestMatcher\AttributesRequestMatcher;
use Symfony\Component\HttpFoundation\RequestStack;
use Symfony\Component\HttpFoundation\Response;
use ThinkDigital\ContaoGridPlugin\Controller\ContentElement\GridWrapperStartController;
use ThinkDigital\ContaoGridPlugin\Controller\ContentElement\GridWrapperStopController;
use ThinkDigital\ContaoGridPlugin\Grid\GridClasses;

/**
 * The wrapper templates open (start) and close (stop) <div>s. Rendered as a
 * back-end list preview, the open <div>s swallow the following list rows and
 * break the element list (and its sorting) after every grid wrapper.
 */
final class GridWrapperControllerTest extends TestCase
{
    /**
     * @return iterable<string, array{string}>
     */
    public static function controllers(): iterable
    {
        yield 'start' => [GridWrapperStartController::class];
        yield 'stop' => [GridWrapperStopController::class];
    }

    #[DataProvider('controllers')]
    public function testBackendPreviewRendersNoMarkup(string $class): void
    {
        $response = $this->render($class, 'backend');

        $this->assertSame('', $response->getContent());
    }

    #[DataProvider('controllers')]
    public function testFrontendStillRendersTheTemplate(string $class): void
    {
        $response = $this->render($class, 'frontend');

        $this->assertSame('<div>template</div>', $response->getContent());
    }

    /**
     * Bootstrap display classes belong on the outer grid column, like col-* and
     * u-hidden: on the inner element they hide only the content and leave an
     * empty column. Look-alikes (my-customized-class, d-custom) stay inside.
     */
    public function testDisplayClassesGoOnTheGridColumn(): void
    {
        $template = null;
        $this->render(
            GridWrapperStartController::class,
            'frontend',
            serialize(['', 'd-md-flex my-customized-class d-print-none d-custom']),
            ['type' => 'dma_simplegrid_wrapper_start', 'dma_simplegrid_columnsettings' => serialize([['xs' => '', 'sm' => '', 'md' => '', 'lg' => '6', 'xl' => 'hide']])],
            $template,
        );

        $this->assertSame('d-md-flex d-print-none col-lg-6 d-xl-none', $template->get('wrapper_grid_class'));
        $this->assertSame('c-wrapper my-customized-class d-custom', $template->get('wrapper_inner_class'));
    }

    /** Without any column class the wrapper is full width, also when it carries visibility classes. */
    public function testVisibilityOnlyWrapperKeepsFullWidth(): void
    {
        $template = null;
        $this->render(GridWrapperStartController::class, 'frontend', serialize(['', 'd-lg-none']), ['type' => 'dma_simplegrid_wrapper_start'], $template);

        $this->assertSame('col-12 d-lg-none', $template->get('wrapper_grid_class'));
    }

    /**
     * @param array<string, mixed> $row
     */
    private function render(string $class, string $scope, ?string $cssId = null, array $row = ['type' => 'text'], ?FragmentTemplate &$template = null): Response
    {
        $matcher = new ScopeMatcher(
            new AttributesRequestMatcher(['_scope' => 'backend']),
            new AttributesRequestMatcher(['_scope' => 'frontend']),
            new RequestStack(),
        );

        $container = new Container();
        $container->set('contao.routing.scope_matcher', $matcher);

        $controller = GridWrapperStartController::class === $class ? new $class(new GridClasses()) : new $class();
        $controller->setContainer($container);

        $model = $this->createMock(ContentModel::class);
        $cssId ??= serialize(['', '']);
        $model->method('__get')->willReturnCallback(static fn (string $key) => 'cssID' === $key ? $cssId : null);
        $model->method('row')->willReturn($row + ['cssID' => $cssId]);

        $template = new FragmentTemplate('content_element/grid_wrapper', static fn () => new Response('<div>template</div>'));
        $request = new Request([], [], ['_scope' => $scope]);

        return (new \ReflectionMethod($controller, 'getResponse'))->invoke($controller, $template, $model, $request);
    }
}
