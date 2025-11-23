import { BaseRepository } from './BaseRepository';
import { Comment } from '@trivy-scanner/types';
import { SqlParams } from '../types/express';
import logger from '../utils/logger';

export class CommentRepository extends BaseRepository {
  /**
   * Get all comments for a vulnerability
   */
  async getVulnerabilityComments(vulnerabilityId: number): Promise<Comment[]> {
    const comments = await this.queryMany<Comment>(
      `
      SELECT
        id,
        vulnerability_id,
        author,
        comment,
        comment_type,
        created_at
      FROM comments
      WHERE vulnerability_id = $1
      ORDER BY created_at DESC
      `,
      [vulnerabilityId]
    );

    return comments;
  }

  /**
   * Add a new comment
   */
  async addComment(comment: Omit<Comment, 'id' | 'created_at'>): Promise<number> {
    const result = await this.queryOne<{ id: number }>(
      `
      INSERT INTO comments (vulnerability_id, author, comment, comment_type, created_at)
      VALUES ($1, $2, $3, $4, NOW())
      RETURNING id
      `,
      [comment.vulnerability_id, comment.author, comment.comment, comment.comment_type]
    );

    if (!result) {
      throw new Error('Failed to create comment');
    }

    logger.info(`Added comment to vulnerability ${comment.vulnerability_id}`);
    return result.id;
  }

  /**
   * Delete a comment
   */
  async deleteComment(commentId: number, vulnerabilityId: number): Promise<boolean> {
    const result = await this.query(
      'DELETE FROM comments WHERE id = $1 AND vulnerability_id = $2',
      [commentId, vulnerabilityId]
    );

    if (this.getRowCount(result) > 0) {
      logger.info(`Deleted comment ${commentId} from vulnerability ${vulnerabilityId}`);
      return true;
    }

    return false;
  }

  /**
   * Update a comment
   */
  async updateComment(
    commentId: number,
    vulnerabilityId: number,
    updates: { comment?: string; comment_type?: string }
  ): Promise<boolean> {
    const updateFields: string[] = [];
    const params: SqlParams = [];
    let paramIndex = 1;

    if (updates.comment) {
      updateFields.push(`comment = $${paramIndex++}`);
      params.push(updates.comment);
    }

    if (updates.comment_type) {
      updateFields.push(`comment_type = $${paramIndex++}`);
      params.push(updates.comment_type);
    }

    if (updateFields.length === 0) {
      return false;
    }

    params.push(commentId, vulnerabilityId);

    const result = await this.query(
      `
      UPDATE comments
      SET ${updateFields.join(', ')}, updated_at = NOW()
      WHERE id = $${paramIndex} AND vulnerability_id = $${paramIndex + 1}
      `,
      params
    );

    return this.getRowCount(result) > 0;
  }

  /**
   * Get comments by author
   */
  async getCommentsByAuthor(author: string): Promise<Comment[]> {
    const comments = await this.queryMany<Comment>(
      `
      SELECT
        c.*,
        v.cve_id,
        v.package_name
      FROM comments c
      JOIN vulnerabilities v ON c.vulnerability_id = v.id
      WHERE c.author = $1
      ORDER BY c.created_at DESC
      `,
      [author]
    );

    return comments;
  }

  /**
   * Get recent comments
   */
  async getRecentComments(limit: number = 10): Promise<Comment[]> {
    const comments = await this.queryMany<Comment>(
      `
      SELECT
        c.*,
        v.cve_id,
        v.package_name,
        v.severity
      FROM comments c
      JOIN vulnerabilities v ON c.vulnerability_id = v.id
      ORDER BY c.created_at DESC
      LIMIT $1
      `,
      [limit]
    );

    return comments;
  }

  /**
   * Get comment count for a vulnerability
   */
  async getCommentCount(vulnerabilityId: number): Promise<number> {
    const result = await this.queryOne<{ count: string }>(
      'SELECT COUNT(*) as count FROM comments WHERE vulnerability_id = $1',
      [vulnerabilityId]
    );

    return parseInt(result?.count || '0');
  }
}