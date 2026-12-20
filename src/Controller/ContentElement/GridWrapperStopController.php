<?php

declare(strict_types=1);

namespace ThinkDigital\ContaoGridPlugin\Controller\ContentElement;

use Contao\ContentModel;
use Contao\CoreBundle\Controller\ContentElement\AbstractContentElementController;
use Contao\CoreBundle\DependencyInjection\Attribute\AsContentElement;
use Contao\CoreBundle\Twig\FragmentTemplate;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Grid wrapper (stop) — closes the four <div>s opened by
 * GridWrapperStartController. Type name `dma_simplegrid_wrapper_stop` unchanged
 * (CONTAO6_MIGRATION.md ADR-3 / ADR-14).
 */
#[AsContentElement('dma_simplegrid_wrapper_stop', category: 'designplusPlugins', template: 'content_element/grid_wrapper_stop')]
class GridWrapperStopController extends AbstractContentElementController
{
    protected function getResponse(FragmentTemplate $template, ContentModel $model, Request $request): Response
    {
        // Back-end list preview: the template opens/closes <div>s, which would
        // swallow the following list rows and break the element list (and its
        // sorting) after every wrapper. Contao's type label is enough there.
        if ($this->isBackendScope($request)) {
            return new Response('');
        }

        return $template->getResponse();
    }
}
